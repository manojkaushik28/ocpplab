"""Validated local-only service settings shared by development tools."""
import os
import re


def port(name, default):
    value = os.environ.get(name, str(default))
    if not re.fullmatch(r'[0-9]{1,5}', value) or not 1024 <= int(value) <= 65535:
        raise RuntimeError(name + ' must be an unprivileged loopback port (1024..65535).')
    return int(value)


def identity_project():
    value = os.environ.get('LAB_IDENTITY_PROJECT', 'ev-charging-lab-identity')
    if not re.fullmatch(r'ev-charging-lab-[a-z0-9][a-z0-9-]{0,47}', value):
        raise RuntimeError('LAB_IDENTITY_PROJECT must be an ev-charging-lab- namespace using lowercase letters, digits and hyphens.')
    return value
