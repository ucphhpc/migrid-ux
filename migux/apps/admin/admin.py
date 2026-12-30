# --- BEGIN_HEADER ---
#
# admin.py - functions for serving the admin app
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
Route definitions for migux.apps.admin
"""

from __future__ import annotations

import os
from typing import Any


def accountreqs_table_generate_args(
    _request, data: list[dict[str, Any]] | None = None
):
    """
    Generate render_info for the listing of account requests.
    """

    return {
        "template_args": {
            "account_requests": data or [],
        },
        "template_name": "account_requests_table",
    }


def users_table_generate_args(_request, data: dict[str, Any] | None = None):
    """
    Generate render_info for the listing of created users.
    """

    data = data or {}

    return {
        "template_args": {
            "users": data.get("users", []),
            "users_search_total": data.get("users_search_total", 0),
        },
        "template_name": "users_table",
    }


def csrf_tokens_generate_args(_request, data=None):
    """
    Generate render_info for the listing of tokens.
    """

    return {
        "template_args": {
            "csrf_tokens": data,
        },
        "template_name": "csrf_tokens",
    }


def accountreqs_popup_generate_args(_request, data=None):
    """
    Generate render_info the account request pop.
    """

    return {
        "template_args": {
            "account_request": data,
        },
        "template_name": "account_request_popup",
    }


def users_popup_generate_args(_request, data=None):
    """
    Generate render_info for the user popup.
    """

    return {
        "template_args": {
            "user": data,
        },
        "template_name": "user_popup",
    }


TEMPLATE_FOLDER = os.path.join(os.path.dirname(__file__), "templates")
TEMPLATE_ROUTES = {
    "GET /accountreqs/table": {
        "generate_args": accountreqs_table_generate_args
    },
    "GET /accountreqs/popup": {
        "generate_args": accountreqs_popup_generate_args
    },
    "GET /users/table": {"generate_args": users_table_generate_args},
    "GET /users/popup": {"generate_args": users_popup_generate_args},
    "GET /csrf_tokens": {"generate_args": csrf_tokens_generate_args},
}
