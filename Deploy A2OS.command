#!/bin/bash
# Double-click this file in Finder to deploy the latest code to https://a2os.duckdns.org
cd "$(dirname "$0")"
./scripts/deploy.sh
echo
read -n 1 -s -r -p "Press any key to close…"
