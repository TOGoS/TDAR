#!/usr/bin/bash

# This is here so you can use it to launch commands in MinGW
# as an alternative to `/usr/bin/bash -l -c "command goes here"`

. /etc/profile

exec "$@"
