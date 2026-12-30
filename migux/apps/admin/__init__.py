# --- BEGIN_HEADER ---
#
# __init__ - admin app package definition
# Copyright (C) 2025-2026  SCIENCE HPC Center at UCPH
#
# This file is part of MiGrid-UX.
#
# MiGrid-UX is free software: you can redistribute it and/or modify it under the
# terms of the GNU General Public License version 2 (LICENSES/LICENSE.GPLv2 or
# https://opensource.org/license/gpl-2.0) or any later version at your option.
# The MiGrid-UX files may NOT be copied, modified, or distributed except
# according to those terms.
#
# --- END_HEADER ---

"""
Expose migux.apps.admin definitions.
"""

from .admin import TEMPLATE_FOLDER, TEMPLATE_ROUTES

__all__ = ["TEMPLATE_FOLDER", "TEMPLATE_ROUTES"]
