#!/bin/zsh
cd /Users/ps/Developer/matter
C=.cache/studio/nature; P=public/assets/pictures; s=$1
w=$(grep '"width"' $P/$s.json | tr -dc 0-9); h=$(grep '"height"' $P/$s.json | tr -dc 0-9)
cwebp -quiet -q 84 $C/$s.png -o $P/$s.webp
if [ $w -ge $h ]; then cwebp -quiet -q 80 -resize 800 0 $C/$s.png -o $P/$s-800.webp; else cwebp -quiet -q 80 -resize 0 800 $C/$s.png -o $P/$s-800.webp; fi
cwebp -quiet -q 80 $C/$s-depth.png -o $P/$s-depth.webp
ls -l $P/$s*.webp | awk '{print $5, $9}'
