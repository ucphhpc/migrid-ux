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
        "template_name": "account_requests",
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


def view_account_request(_request, data=None):
    """
    Generate render_info for the listing of tokens.
    """

    return {
        "template_args": {
            "account_request": data,
        },
        "template_name": "view",
    }


TEMPLATE_FOLDER = os.path.join(os.path.dirname(__file__), "templates")
TEMPLATE_ROUTES = {
    "GET /": {"generate_args": list_account_requests},
    "GET /csrf_tokens": {"generate_args": list_csrf_tokens},
    "POST /view": {"generate_args": view_account_request},
}
