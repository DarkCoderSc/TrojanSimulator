Crystal Clear KDE source artwork

Copyright (C) 2005 Everaldo Coelho. The ten PNGs in this directory are the original 128 × 128 artwork from Debian’s archive of the original Crystal Clear icon theme. The files retain their original bytes. Debian identifies their license as GNU LGPL version 2.1 or later. See COPYING.txt for the license text. The artwork comes without warranty.

Source package and Debian copyright notice
https://archive.debian.org/debian/pool/main/k/kde-icons-crystalclear/
kde-icons-crystalclear_0.0.20050623.dfsg.1.orig.tar.gz
kde-icons-crystalclear_0.0.20050623.dfsg.1-2.diff.gz (debian/copyright)

Reproduction

The simulator reconstructs the following 256 px icons with licenses/crystal-clear/reconstruct_icons.py in the project source distribution. The six coefficients register the master to the original Windows icon footprint. Copy the recipe into this directory and run these commands using Python 3, Pillow and NumPy. The recipe is supplied under the same LGPL terms as these derivatives. Output paths in these examples write to the current directory.

actions-exit.png comes from 128x128/actions/exit.png.
python3 reconstruct_icons.py actions-exit.png turn-off.png 0.97900709 0 3.29777778 0 0.97900709 4.29777778

actions-forward.png comes from 128x128/actions/forward.png.
python3 reconstruct_icons.py actions-forward.png forward.png 0.97869833 0 0.72661349 0 0.97869833 2.72661349

actions-gohome.png comes from 128x128/actions/gohome.png.
python3 reconstruct_icons.py actions-gohome.png home.png 0.96643093 0 4.29684056 0 0.96643093 1.29684056

actions-reload.png comes from 128x128/actions/reload.png.
python3 reconstruct_icons.py actions-reload.png refresh.png 0.95356189 0 6.94407836 0 0.95356189 9.02974176

actions-stop.png comes from 128x128/actions/stop.png.
python3 reconstruct_icons.py actions-stop.png stop.png 0.98274928 0 2.20809249 0 0.98274928 -0.79190751

actions-viewmag.png comes from 128x128/actions/viewmag.png.
python3 reconstruct_icons.py actions-viewmag.png search.png 1.0040568 0 -3.87423935 0 1.0040568 -5.51926978 --windows-search

apps-back.png comes from 128x128/apps/back.png.
python3 reconstruct_icons.py apps-back.png back.png 0.97043085 0 2.78485181 0 0.97043085 0.78485181

apps-password.png comes from 128x128/apps/password.png.
python3 reconstruct_icons.py apps-password.png activation.png 0.99413679 0 -0.24950884 0 0.99413679 -0.24950884

filesystems-services.png comes from 128x128/filesystems/services.png.
python3 reconstruct_icons.py filesystems-services.png favorites.png 0.98944387 0 1.35118435 0 0.98944387 4.62821833

mimetypes-make.png comes from 128x128/mimetypes/make.png.
python3 reconstruct_icons.py mimetypes-make.png library.png 0.98407296 0 2.91124506 0 0.98407296 1.66285596

Editable SVG files in this directory reproduce Windows-specific artwork and are subject to the BricoPack notice in ../../LICENSE.txt. The upstream KDE license applies to the ten original KDE PNGs and their corresponding derivatives. The source of the History icon combines the original blue folder with history-clock.svg. The other SVGs directly render their corresponding 256 px icons.
