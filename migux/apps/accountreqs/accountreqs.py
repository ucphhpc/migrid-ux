"""
Route definitions for migux.apps.accountreqs
"""

from __future__ import annotations

import os
from typing import Any

from flask import Request


def list_account_requests(
    _request: Request, data: list[dict[str, Any]] | None = None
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


def list_users(_request: Request, data: list[dict[str, Any]] | None = None):
    """
    Generate render_info for the listing of created users.
    """

    return {
        "template_args": {
            "users": data or [],
        },
        "template_name": "users_table",
    }


def list_csrf_tokens(_request, data=None):
    """
    Generate render_info for the listing of tokens.
    """

    return {
        "template_args": {
            "csrf_tokens": data,
        },
        "template_name": "csrf_tokens",
    }


def account_request_popup(_request, data=None):
    """
    Generate render_info the account request pop.
    """

    return {
        "template_args": {
            "account_request": data,
        },
        "template_name": "account_request_popup",
    }


def user_popup(_request, data=None):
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
    "GET /table": {"generate_args": list_account_requests},
    "GET /users": {"generate_args": list_users},
    "POST /users/view": {"generate_args": user_popup},
    "GET /csrf_tokens": {"generate_args": list_csrf_tokens},
    "POST /view": {"generate_args": account_request_popup},
}
