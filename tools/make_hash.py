#!/usr/bin/env python3
"""Generate a werkzeug password hash for a given password."""

import sys
from werkzeug.security import generate_password_hash

if __name__ == "__main__":
    if len(sys.argv) > 1:
        pwd = sys.argv[1]
    else:
        pwd = input("Password: ")
    print(generate_password_hash(pwd))
