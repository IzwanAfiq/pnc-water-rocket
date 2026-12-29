# PNC Water Rocket Challenge

A 3D water rocket competition game by PNC Robotics. `index.html` is the whole game; Vercel serves it as it is.

To change the game, edit the files in `source/`, then:

    cd source && npm ci && mkdir -p dist && python3 build.py && cp dist/index.html ../index.html
