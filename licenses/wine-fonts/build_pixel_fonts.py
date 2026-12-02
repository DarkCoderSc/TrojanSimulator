#!/usr/bin/env python3
"""Compile 1-bit glyphs as grid-aligned WOFF outlines; maintenance only."""
from pathlib import Path
import argparse
import hashlib
import json
from PIL import ImageFont
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.ttLib import TTFont, newTable

SOURCE=Path(__file__).resolve().parent
ROOT=SOURCE.parents[1]
OUT=ROOT/'projects/subseven/2.2/web/assets/fonts'
# Optional proprietary source fonts are never bundled or read from the host OS.
SYSTEM=SOURCE/'system-fonts'
CORE=SOURCE/'corefonts'
CHARS=set(range(32,256))|{ord(bytes([i]).decode('cp1252')) for i in range(128,256) if i not in (129,141,143,144,157)}
SPECS=[
 ('sans-11',SOURCE/'ms_sans_serif.ttf',13,11,11,2,400),
 ('courier-12',CORE/'cour.ttf',12,12,12,3,400),
 ('courier-12-italic',CORE/'couri.ttf',12,12,11,4,400,True),
 ('courier-13',CORE/'cour.ttf',13,13,13,2,400),
 ('courier-19-bold',CORE/'courbd.ttf',19,19,16,5,700),
 ('arial-11',SYSTEM/'Arial.ttf',11,11,11,3,400),
 ('arial-12',SYSTEM/'Arial.ttf',12,12,12,3,400),
]

def compile_font(name,source,strike,em,ascent,descent,weight,italic=False):
    bitmap=ImageFont.truetype(str(source),strike,layout_engine=ImageFont.Layout.BASIC)
    original=TTFont(source);supported=set(original.getBestCmap());copyrights=[n.toUnicode() for n in original['name'].names if n.nameID in (0,13,14)]
    codes=sorted(CHARS&supported);names={c:f'uni{c:04X}' for c in codes};order=['.notdef']+list(names.values());glyphs={};metrics={}
    for code,glyph_name in [(63,'.notdef')]+list(names.items()):
        character=chr(code)
        # A single-glyph bounding box can disagree with the embedded bitmap's
        # bearing (notably Courier e). Rasterize with cap-height sentinels and
        # isolate the middle glyph, keeping a shared baseline and overhangs.
        prefix='0    ';origin=round(bitmap.getlength(prefix));advance=round(bitmap.getlength(character))
        mask,offset=bitmap.getmask2(prefix+character+'    0',mode='1')
        width,height=mask.size;pixels=list(mask);pen=TTGlyphPen(None);ink_left=[]
        first_column=max(0,origin-offset[0]-2);last_column=min(width,origin-offset[0]+advance+2)
        # Windows GDI's small Courier "a" retains this shoulder pixel. The
        # same difference is independently visible in the title, startup
        # button and password label of the original museum capture.
        if name in ('courier-12','courier-13') and character=='a':
            pixels[(bitmap.getmetrics()[0]-offset[1]-5)*width+origin-offset[0]+1]=255
        # The small italic i's middle step is one pixel left in GDI. Confirmed
        # independently by selected "server settings" and "e-mail" captures.
        if italic and character=='i':
            row=bitmap.getmetrics()[0]-offset[1]-4
            pixels[row*width+origin-offset[0]+3]=255
            pixels[row*width+origin-offset[0]+4]=0
        # One contour per horizontal ink run: all edges remain on integer pixels.
        for y in range(height):
            x=first_column
            while x<last_column:
                if not pixels[y*width+x]:x+=1;continue
                first=x
                while x<last_column and pixels[y*width+x]:x+=1
                left=(offset[0]+first-origin)*100;right=(offset[0]+x-origin)*100;top=(bitmap.getmetrics()[0]-offset[1]-y)*100;bottom=top-100
                ink_left.append(left)
                pen.moveTo((left,bottom));pen.lineTo((left,top));pen.lineTo((right,top));pen.lineTo((right,bottom));pen.closePath()
        glyphs[glyph_name]=pen.glyph();metrics[glyph_name]=(round(bitmap.getlength(character))*100,min(ink_left,default=0))
    fb=FontBuilder(em*100,isTTF=True);fb.setupGlyphOrder(order);fb.setupCharacterMap(names);fb.setupGlyf(glyphs);fb.setupHorizontalMetrics(metrics)
    fb.setupHorizontalHeader(ascent=ascent*100,descent=-descent*100,lineGap=0)
    family='Sub7 Pixel '+name
    fb.setupNameTable({'familyName':family,'styleName':'Italic' if italic else 'Regular','uniqueFontIdentifier':'TrojanSimulator-Pixel-'+name+'-2','fullName':family,'psName':'TrojanSimulatorPixel-'+name,'version':'Version 2.0','copyright':'Derived locally from '+source.name+'. '+ ' '.join(dict.fromkeys(copyrights))})
    fb.setupOS2(version=4,sTypoAscender=ascent*100,sTypoDescender=-descent*100,sTypoLineGap=0,usWinAscent=ascent*100,usWinDescent=descent*100,usWeightClass=weight,fsSelection=0x80|(1 if italic else 0x20 if weight==700 else 0x40),yStrikeoutSize=100,yStrikeoutPosition=300 if italic else 400)
    fb.font['head'].macStyle=(1 if weight==700 else 0)|(2 if italic else 0)
    fb.setupPost();fb.setupMaxp();gasp=newTable('gasp');gasp.gaspRange={65535:1};fb.font['gasp']=gasp
    fb.font['head'].created=fb.font['head'].modified=3877977600;fb.font.recalcTimestamp=False
    fb.font.flavor='woff';target=OUT/(name+'.woff');fb.save(target)
    adjustments=({'a':'One shoulder pixel restored; three original screenshot occurrences.'} if name in ('courier-12','courier-13') else {'i':'One middle step shifted left; two original selected-button captures.'} if italic else {})
    return {'name':name,'source':source.name,'source_sha256':hashlib.sha256(source.read_bytes()).hexdigest(),'source_raster_size':strike,'css_size':em,'line_height':ascent+descent,'italic':italic,'glyphs':len(codes),'output':str(target.relative_to(ROOT)),'sha256':hashlib.sha256(target.read_bytes()).hexdigest(),'transformation':'Context-rasterized FreeType monochrome glyphs on a shared baseline, compiled to integer-grid outlines; no smoothing or scaling.','gdi_adjustments':adjustments,'source_notices':list(dict.fromkeys(copyrights)),'listen_on_port_width':bitmap.getlength('listen on port') if name=='sans-11' else None}

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('fonts',nargs='*',help='Font names to rebuild; defaults to the bundled Wine sans-11 source')
    args=parser.parse_args();names=args.fonts or ['sans-11'];specs={s[0]:s for s in SPECS}
    for name in names:
        if name not in specs:parser.error('Unknown font: '+name)
        if not specs[name][1].is_file():parser.error('Missing optional source font: '+str(specs[name][1].relative_to(ROOT)))
    OUT.mkdir(parents=True,exist_ok=True);records=[compile_font(*specs[name]) for name in dict.fromkeys(names)]
    report=ROOT/'.tmp/pixel-fonts.json';report.parent.mkdir(exist_ok=True)
    report.write_text(json.dumps(records,indent=2,ensure_ascii=False)+'\n')
    print(json.dumps([{'name':r['name'],'glyphs':r['glyphs']} for r in records]))

if __name__=='__main__':main()
