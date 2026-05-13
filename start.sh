#!/bin/bash
if ! python3 -m pip --version &> /dev/null; then
    echo "Installing pip..."
    curl -sS https://bootstrap.pypa.io/get-pip.py -o get-pip.py
    python3 get-pip.py --user
fi
export PATH="/root/.local/bin:$PATH"
python3 -m pip install -r requirements.txt
python3 app.py
