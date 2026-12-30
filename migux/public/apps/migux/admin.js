/*
# --- BEGIN_HEADER ---
#
# admin.js - admin app functionality for MiGrid-UX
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
*/
import { AppBase, APP_COMPONENTS, APP_DEFINITION } from "../../lib/app.js";
import { Tabs } from "../../components/Tabs.js";
import {
  NO_VALUE,
  asObservable,
  computedValue,
  observedArray,
  observedHtml,
} from "../../lib/observable.js";

function _someTruthyValue(arrayOfValues) {
  return arrayOfValues.some((value) => !!value);
}

/**
 * Get a string message from an Error, to display to the user.
 * @param {Error} error
 * @returns A string representation of the error.
 */
function messageFromError(error) {
  if (error.message !== undefined && error.message !== "") {
    return error.message;
  } else {
    return "unknown error occured";
  }
}

export class AdminApp extends AppBase {
  constructor(state, options) {
    super(state, options);
  }

  accountRequestsSummaryRequest() {
    const namespace = this.state.formState("account_requests");
    const requestOptions = {
      headers: {
        "Content-Type": "application/json",
      },
    };

    this.request("/admin/accountreqs/summary", requestOptions, namespace)
      .then(async (resp) => {
        const result = await resp.json();
        if (typeof result.error === "string" && result.error) {
          throw new Error(result.error);
        }

        const summary = result.data.summary;
        namespace.summary_total(summary.total);
        namespace.summary_requested(summary.requested);
        namespace.summary_pending(summary.peer_pending);
        namespace.summary_accepted(summary.peer_accepted);
        namespace.summary_invalid_peer_contact(summary.invalid_peer_contact);
      })
      .catch((error) => {
        namespace.error_message(messageFromError(error));
      });
  }

  createdUsersSummaryRequest() {
    const namespace = this.state.formState("created_users");
    const requestOptions = {
      headers: {
        "Content-Type": "application/json",
      },
    };

    this.request("/admin/users/summary", requestOptions, namespace)
      .then(async (resp) => {
        const result = await resp.json();
        if (typeof result.error === "string" && result.error) {
          throw new Error(result.error);
        }

        namespace.summary_total(result.data.summary.total);
        this.createdUsersPagination();
      })
      .catch((error) => {
        namespace.error_message(messageFromError(error));
      });
  }

  userPopup(_detail, _namespace, _inputEl, distinguishedName) {
    const createdUsersNamespace = this.state.formState("created_users");
    createdUsersNamespace.error_message("");
    this.closeContextMenu();

    let requestOptions = {
      method: "GET",
      query: { user_dn: distinguishedName },
    };

    const namespace = this.state.formState("user_popup");
    return this.request("/admin/users/popup", requestOptions)
      .then(async (res) => {
        const result = await res.text();
        namespace.viewed_user(result);
        namespace.visible(true);
        this.rebind(namespace, "html", "viewed_user");
      })
      .catch((error) => {
        namespace.viewed_user("");
        namespace.visible(false);
        createdUsersNamespace.error_message(messageFromError(error));
      });
  }

  userPopupClose() {
    const namespace = this.state.formState("user_popup");
    namespace.viewed_user("");
    namespace.visible(false);
  }

  userResetTwoFactorKey(_detail, _namespace, _inputEl, user) {
    this.closeContextMenu();
    const namespace = this.state.formState("created_users");

    let requestOptions = {
      method: "POST",
      data: { user_dn: user.dn },
    };

    const csrfToken = this.getCsrfToken(
      "POST",
      "/admin/users/reset_twofactor_key",
    );
    if (csrfToken) {
      requestOptions.data.csrf_token = csrfToken.csrf_token();
    }

    return this.request("/admin/users/reset_twofactor_key", requestOptions)
      .then(async (res) => {
        const result = await res.json();
        if (typeof result.error === "string" && result.error) {
          throw new Error(result.error);
        }

        this.setPopup(
          "Successfully reset two-factor authentication key",
          `The two-factor authentication key for ${user.fullName} has been reset.`,
        );
        this.showPopup();
      })
      .catch((error) => {
        namespace.error_message(messageFromError(error));
      });
  }

  createdUsersPagination() {
    const namespace = this.state.formState("created_users");
    const paginationUl = document.querySelector(
      "nav#created_users_table_pagination > ul",
    );
    const search_total = namespace.search_total();
    const limit = namespace.limit();
    const offset = namespace.offset();
    namespace.interval_start(offset + 1);
    namespace.interval_end(Math.min(offset + limit, search_total));
    const curPage = Math.floor(offset / limit);
    const totalPages = Math.ceil(search_total / limit);

    // remove old navigation page elements
    const pageItemLis = paginationUl.querySelectorAll(
      ".page-item:not(.page-prev,.page-next)",
    );
    for (let pageItemLi of pageItemLis) {
      pageItemLi.remove();
    }

    const pageNextLi = paginationUl.querySelector("li.page-next");
    const pageNextBtn = pageNextLi.querySelector("button");
    const pagePrevLi = paginationUl.querySelector("li.page-prev");
    const pagePrevBtn = pagePrevLi.querySelector("button");

    const curPageIsFirst = curPage == 0;
    const curPageIsLast = curPage + 1 == totalPages;

    pagePrevBtn.disabled = curPageIsFirst;
    pageNextBtn.disabled = curPageIsLast;

    if (curPageIsFirst) {
      pagePrevBtn.classList.add("disabled");
    } else {
      pagePrevBtn.classList.remove("disabled");
    }

    if (curPageIsLast) {
      pageNextBtn.classList.add("disabled");
    } else {
      pageNextBtn.classList.remove("disabled");
    }

    for (let page = 0; page < totalPages; page++) {
      const pageItemLi = document.createElement("li");
      pageItemLi.classList = "page-item";

      const pageItemBtn = document.createElement("button");
      pageItemBtn.setAttribute("type", "button");
      pageItemBtn.classList.add("page-link");
      pageItemBtn.innerHTML = `${page + 1}`;
      pageItemLi.appendChild(pageItemBtn);

      if (page == curPage) {
        pageItemBtn.disabled = true;
        pageItemBtn.classList.add("active");
      } else {
        pageItemBtn.onclick = () => this.usersTablePage(page);
      }

      paginationUl.insertBefore(pageItemLi, pageNextLi);
    }
  }

  resultPlaceholderSpinner(namespace, message) {
    namespace.results_placeholder(`
      <span class="spinner-border" role="status">
        <span class="visually-hidden">Loading...</span>
      </span>
      <span style="vertical-align: center">${message}</span>
    `);
  }

  createdUsersRequest() {
    const namespace = this.state.formState("created_users");

    namespace.results("");
    this.resultPlaceholderSpinner(
      namespace,
      "Fetching created user accounts...",
    );
    namespace.error_message("");

    const requestOptions = {
      query: {
        offset: namespace.offset(),
        limit: namespace.limit(),
        full_name: namespace.full_name(),
        email: namespace.email(),
        organization: namespace.organization(),
        country: namespace.country(),
        created: namespace.created(),
        expire: namespace.expire(),
        comment: namespace.comment(),
      },
    };

    // remove empty fields from query
    for (let key of Object.keys(requestOptions.query)) {
      if (requestOptions.query[key] === "") {
        delete requestOptions.query[key];
      }
    }

    this.request("/admin/users/table", requestOptions, namespace)
      .then(async (resp) => {
        const html = await resp.text();
        const { rowCount, userSearchTotal } = namespace.results(html);
        namespace.count(rowCount);
        namespace.search_total(userSearchTotal);
        if (rowCount === 0) {
          namespace.results_placeholder("Found no created user accounts.");
        } else {
          namespace.results_placeholder("");
          this.rebind(namespace, "html", "results");
        }

        this.createdUsersPagination();
      })
      .catch((error) => {
        namespace.results_placeholder(error.message);
      });
  }

  usersTablePage(page) {
    const namespace = this.state.formState("created_users");

    if (page !== undefined) {
      const pageOffset = page * namespace.limit();
      namespace.offset(pageOffset);
    }

    this.createdUsersRequest();
  }

  usersTableNext() {
    const namespace = this.state.formState("created_users");

    const nextOffset = namespace.offset() + namespace.limit();
    namespace.offset(nextOffset);

    this.createdUsersRequest();
  }

  usersTablePrevious() {
    const namespace = this.state.formState("created_users");

    const prevOffset = namespace.offset() - namespace.limit();
    namespace.offset(prevOffset);

    this.createdUsersRequest();
  }

  accountRequestsRequest() {
    const namespace = this.state.formState("account_requests");

    const requestOptions = {
      query: {
        query: namespace.search_query(),
        state: this.searchState(),
      },
    };

    namespace.count(0);
    namespace.results("");
    this.resultPlaceholderSpinner(namespace, "Fetching account requests...");
    namespace.error_message("");

    this.request("/admin/accountreqs/table", requestOptions, namespace)
      .then(async (resp) => {
        const html = await resp.text();
        const { rowCount, resultRows } = namespace.results(html);
        namespace.count(rowCount);
        if (rowCount === 0) {
          namespace.results_rows([]);
          namespace.results_placeholder("Found no account requests.");
        } else {
          namespace.results_rows(resultRows);
          namespace.results_placeholder("");
        }

        if (rowCount !== 0) {
          this.rebind(namespace, "array", "results_rows");
        }
      })
      .catch((error) => {
        namespace.results_placeholder(error.message);
      });
  }

  accountRequestSelectionChanged() {
    const namespace = this.state.formState("account_requests");
    if (namespace.selecting_all()) {
      // do not process selection changed while all items are being (un)selected
      return;
    }

    const selectAll = namespace.select_all();

    namespace.selecting_one(true);

    // check if any account request row is _not_ selected
    for (const item of namespace.results_rows()) {
      if (!item.selected()) {
        if (selectAll) {
          namespace.select_all(false);
        }
        namespace.selecting_one(false);
        return;
      }
    }

    // all account request rows were selected
    if (!selectAll) {
      namespace.select_all(true);
    }

    namespace.selecting_one(false);
  }

  accountRequestsSelectAll({ value: selectedValue }, namespace) {
    if (namespace.selecting_one()) {
      // do not process selection changed while a single item is being (un)selected
      return;
    }

    namespace.selecting_all(true);
    for (const item of namespace.results_rows()) {
      item.selected(selectedValue);
    }
    namespace.selecting_all(false);
  }

  getSelectedAccountRequestIDs(namespace) {
    const resultsRows = namespace.results_rows();
    const selected = [];
    for (const entry of resultsRows) {
      if (entry.selected()) {
        selected.push(entry.accreq_id());
      }
    }
    return selected;
  }

  async refreshCsrfTokens({
    requests = AdminApp.CONST_STATE_CHANGE_REQUESTS,
  } = {}) {
    const namespace = this.state.namespace("__app__");

    const requestOptions = {
      query: {
        requests: requests,
      },
    };

    return this.request("/admin/csrf_tokens", requestOptions, namespace)
      .then(async (res) => {
        const html = await res.text();
        this._csrfTokenUpdateElements(namespace, html);
      })
      .catch((err) => {
        console.error(err);
      });
  }

  _csrfTokenUpdateElements(namespace, html) {
    const elements = namespace.csrf_tokens(html);
    if (elements.length === 0) {
      namespace.csrf_tokens_entries([]);
    } else {
      namespace.csrf_tokens_entries(elements);
    }
  }

  getCsrfToken(method, operation) {
    const namespace = this.state.namespace("__app__");
    const tokens = namespace.csrf_tokens_entries();
    const token = tokens.find(
      (token) => token.method() === method && token.operation() === operation,
    );
    return token;
  }

  forwardRequest() {
    const namespace = this.state.formState("account_requests");
    const accreq_ids = this.getSelectedAccountRequestIDs(namespace);
    if (accreq_ids.length === 0) {
      namespace.error_message(
        "You must select at least one account request to forward.",
      );
      return;
    }
    namespace.error_message("");

    let requestOptions = {
      method: "POST",
      data: { accreq_ids: accreq_ids },
    };

    const csrfToken = this.getCsrfToken("POST", "/admin/accountreqs/forward");
    if (csrfToken) {
      requestOptions.data.csrf_token = csrfToken.csrf_token();
    }

    return this.request("/admin/accountreqs/forward", requestOptions)
      .then(async (res) => {
        const result = await res.json();
        if (typeof result.error === "string" && result.error) {
          const error = new Error(result.error);
          error.status = 422;
          throw error;
        }

        // update total
        this.accountRequestsSummaryRequest();
        await this.accountRequestsRequest();
      })
      .catch((error) => {
        namespace.error_message(messageFromError(error));
      });
  }

  createUserRequest() {
    const namespace = this.state.formState("account_requests");
    const accreq_ids = this.getSelectedAccountRequestIDs(namespace);
    if (accreq_ids.length === 0) {
      namespace.error_message(
        "You must select at least one account request to create user for.",
      );
      return;
    }
    namespace.error_message("");

    let requestOptions = {
      method: "POST",
      data: { accreq_ids: accreq_ids },
    };

    const csrfToken = this.getCsrfToken("POST", "/admin/users/create");

    if (csrfToken) {
      requestOptions.data.csrf_token = csrfToken.csrf_token();
    }

    return this.request("/admin/users/create", requestOptions)
      .then(async (res) => {
        const result = await res.json();
        if (typeof result.error === "string" && result.error) {
          throw new Error(result.error);
        }

        // update total
        this.accountRequestsSummaryRequest();
        await this.accountRequestsRequest();
      })
      .catch((error) => {
        namespace.error_message(messageFromError(error));
      });
  }

  closeContextMenu() {
    if (document.activeElement !== null) {
      document.activeElement.blur();
    }
  }

  accountRequestPopup(_detail, _namespace, _inputEl, accreqID) {
    const accountRequestsNamespace = this.state.formState("account_requests");
    accountRequestsNamespace.error_message("");
    this.closeContextMenu();

    let requestOptions = {
      method: "GET",
      query: { accreq_id: accreqID },
    };
    const namespace = this.state.formState("account_request_popup");
    return this.request("/admin/accountreqs/popup", requestOptions)
      .then(async (res) => {
        const result = await res.text();
        namespace.viewed_account_request(result);
        namespace.visible(true);
        this.rebind(namespace, "html", "viewed_account_request");
      })
      .catch((error) => {
        namespace.viewed_account_request("");
        namespace.visible(false);
        accountRequestsNamespace.error_message(messageFromError(error));
      });
  }

  accountRequestPopupClose() {
    const namespace = this.state.formState("account_request_popup");
    namespace.visible(false);
    namespace.viewed_account_request("");
  }

  /**
   * Display a reject reason dialog and return a promise of the value.
   * @returns A promise of the reject reason, that is rejected if the dialog is
   * cancelled.
   */
  rejectReasonDialog(selectCount) {
    const adminModal = document.querySelector("#admin-modal");
    if (!adminModal) {
      throw new Error("Could not find form to add reject reason dialog into.");
    }

    const modal = document.createElement("div");
    modal.classList = "migux-popup-container";
    modal.style.display = "block";
    modal.id = "rejectReasonDialog";

    function close() {
      adminModal.removeChild(modal);
    }

    const modalForm = document.createElement("form");
    modalForm.classList = ["modal-dialog"];
    modal.appendChild(modalForm);

    const contentDiv = document.createElement("div");
    contentDiv.classList = ["modal-content"];
    modalForm.appendChild(contentDiv);

    const headerDiv = document.createElement("div");
    headerDiv.classList = ["modal-header"];
    contentDiv.appendChild(headerDiv);

    const titleDiv = document.createElement("div");
    titleDiv.classList = ["modal-title"];
    titleDiv.appendChild(document.createElement("h4")).textContent =
      `Provide reason to reject ${selectCount} account request(s)`;
    headerDiv.appendChild(titleDiv);

    const subtitleDiv = document.createElement("div");
    subtitleDiv.classList = ["modal-subtitle"];
    subtitleDiv.textContent =
      "Here you can provide an optional reason for the rejection of the " +
      "selected account requests. The reason will be appended to the e-mails " +
      "sent to each rejected requesting peer.";
    headerDiv.appendChild(subtitleDiv);

    const bodyDiv = document.createElement("div");
    bodyDiv.classList = ["modal-body"];
    contentDiv.appendChild(bodyDiv);

    const rejectReasonTextArea = document.createElement("textarea");
    rejectReasonTextArea.name = "reject_reason";
    rejectReasonTextArea.maxLength = 4096;
    bodyDiv.appendChild(rejectReasonTextArea);

    const footerDiv = document.createElement("div");
    footerDiv.classList = ["modal-footer"];
    contentDiv.appendChild(footerDiv);

    const cancelButton = document.createElement("button");
    cancelButton.type = "button";
    cancelButton.textContent = "Cancel";
    cancelButton.classList = "btn btn-secondary";
    footerDiv.appendChild(cancelButton);

    const submitButton = document.createElement("button");
    submitButton.type = "submit";
    submitButton.textContent = "Reject";
    submitButton.classList = "btn btn-primary";
    footerDiv.appendChild(submitButton);

    adminModal.appendChild(modal);

    return new Promise((resolve, reject) => {
      modalForm.addEventListener("submit", (ev) => {
        ev.preventDefault();

        if (!modalForm.checkValidity()) {
          return;
        }

        close();
        resolve(rejectReasonTextArea.value);
      });
      cancelButton.addEventListener("click", () => {
        close();
        reject();
      });
    });
  }

  async rejectRequest() {
    const namespace = this.state.formState("account_requests");
    const accreq_ids_to_remove = this.getSelectedAccountRequestIDs(namespace);
    if (accreq_ids_to_remove.length === 0) {
      namespace.error_message(
        "You must select at least one account request to reject.",
      );
      return;
    }
    namespace.error_message("");

    let rejectReason;
    try {
      rejectReason = await this.rejectReasonDialog(accreq_ids_to_remove.length);
    } catch {
      // cancelled
      return;
    }

    let requestOptions = {
      method: "POST",
      data: {
        accreq_ids: accreq_ids_to_remove,
        reject_reason: rejectReason,
      },
    };

    const csrfToken = this.getCsrfToken("POST", "/admin/accountreqs/reject");
    if (csrfToken) {
      requestOptions.data.csrf_token = csrfToken.csrf_token();
    }

    return this.request("/admin/accountreqs/reject", requestOptions)
      .then(async (res) => {
        const result = await res.json();
        if (typeof result.error === "string" && result.error) {
          throw new Error(result.error);
        }

        // update total
        this.accountRequestsSummaryRequest();
        await this.accountRequestsRequest();
      })
      .catch((error) => {
        namespace.error_message(messageFromError(error));
      });
  }

  tooltipHide(_details, _namespace, element) {
    const elem = element.querySelector(".MiguxTooltip");
    if (elem) {
      elem.style.display = "none";
    }
  }

  tooltipShow(_details, _namespace, element) {
    const elem = element.querySelector(".MiguxTooltip");
    if (elem) {
      elem.style.display = "";
    }
  }

  onInitialize() {
    this.accountRequestsSummaryRequest();
    this.createdUsersSummaryRequest();
    // this is done implicitly inside _initializeAccountRequestsTable, by change
    // event handler being called when added, which may be a bug
    // this.accountRequestsRequest("");
    this.createdUsersRequest();
    this._initializeTabChangedHandling();

    // Get the initial csrf tokens for the available operations
    this.refreshCsrfTokens();
  }

  searchState() {
    const selectedTabIndex = this.state
      .namespace("__app__")
      .selected_tab_index();
    switch (selectedTabIndex) {
      case 0:
        return "created";
      case 1:
        return "requested";
      case 2:
        return "pending";
      case 3:
        return "accepted";
      case 4:
        return "invalid_peer_contact";
    }
  }

  tabLabel() {
    const selectedTabIndex = this.state
      .namespace("__app__")
      .selected_tab_index();
    switch (selectedTabIndex) {
      case 1:
        return "Requested";
      case 2:
        return "Pending";
      case 3:
        return "Accepted";
      case 4:
        return "Invalid peer contact";
      default:
        return "Unknown";
    }
  }

  showPopup() {
    const popupState = this.state.namespace("popup");
    popupState.visible(true);
  }

  hidePopup() {
    const popupState = this.state.namespace("popup");
    popupState.visible(false);
  }

  setPopup(title, message, { primary_label = "Close" } = {}) {
    const popupState = this.state.namespace("popup");
    popupState.title(title);
    popupState.message(message);
    popupState.primary_label(primary_label);
  }

  _initializeTabChangedHandling() {
    const appNamespace = this.state.namespace("__app__");
    const namespace = this.state.formState("account_requests");
    asObservable(appNamespace.selected_tab_index).addEventListener(
      "change",
      () => {
        const state = this.searchState();
        if (state !== undefined) {
          namespace.account_request_tab_label(this.tabLabel());
        }
        namespace.account_request_tab_selected_requested(state == "requested");
        namespace.account_request_tab_selected_pending(state == "pending");
        namespace.account_request_tab_selected_accepted(state == "accepted");
        namespace.account_request_tab_selected_invalid_peer_contact(
          state == "invalid_peer_contact",
        );

        if (state == "created") {
          return;
        }

        namespace.select_all(false);

        this.accountRequestsRequest();
      },
    );
  }
}

AdminApp.CONST_ACCOUNT_REQUESTS_LISTING_COLNAMES = [
  "organization",
  "country",
  "state",
  "peers_full_name",
  "peers_email",
  "comment",
  "created",
];

AdminApp.CONST_STATE_CHANGE_REQUESTS = [
  "method=POST&operation=/admin/accountreqs/fetch",
  "method=POST&operation=/admin/accountreqs/forward",
  "method=POST&operation=/admin/accountreqs/reject",
  "method=POST&operation=/admin/accountreqs/save",
  "method=POST&operation=/admin/users/create",
  "method=POST&operation=/admin/users/reset_twofactor_key",
];

export const App = AdminApp;

(function () {
  function makeCsrfTokenState() {
    return {
      csrf_tokens: observedHtml(NO_VALUE, {
        select: "div",
        // This is called when the csrf_tokens is changed
        decodeHtml: (subtreeEl) => {
          const tokenEls = Array.from(
            subtreeEl.querySelectorAll('div[class="csrf-token"]'),
          );

          const csrfElements = tokenEls.map((tokenEl) => {
            return {
              method: tokenEl.querySelector("div[class=csrf-token-method]")
                .textContent,
              operation: tokenEl.querySelector(
                "div[class=csrf-token-operation]",
              ).textContent,
              csrf_token: tokenEl.querySelector("div[class=csrf-token-token]")
                .textContent,
            };
          });
          return csrfElements;
        },
      }),
      csrf_tokens_entries: observedArray(NO_VALUE, {
        definition: {
          method: NO_VALUE,
          operation: NO_VALUE,
          csrf_token: NO_VALUE,
        },
      }),
    };
  }

  AdminApp[APP_COMPONENTS] = [Tabs];
  AdminApp[APP_DEFINITION] = {
    __app__: {
      ...makeCsrfTokenState(),
      disable_close: (state) => {
        const observing = new Set();
        for (const [, formNamespace] of Object.entries(state.forms)) {
          observing.add(formNamespace.submitted);
        }
        return computedValue(_someTruthyValue, observing);
      },
      selected_tab_index: 1,
    },
    // An appwide popup dialog to display
    // messages and receive user confirmation.
    // Disabled and empty at construction
    popup: {
      visible: false,
      title: "",
      message: "",
      primary_label: "",
      secondary_label: "",
    },
    forms: {
      created_users: {
        count: 0,
        search_total: 0,
        summary_total: 0,
        // pagination
        interval_start: 0,
        interval_end: 0,
        offset: 0,
        limit_selection: "10",
        limit: (state) => {
          const created_users_ns = state.forms.form__created_users;
          const observing = new Set();
          observing.add(created_users_ns.limit_selection);
          return computedValue((values) => {
            const limit = parseInt(values[0]);

            // align offset to limit multiple
            const offset = created_users_ns.offset();
            if (offset % limit != 0) {
              created_users_ns.offset(Math.floor(offset / limit) * limit);
            }

            return limit;
          }, observing);
        },
        // user search filtres
        full_name: "",
        email: "",
        organization: "",
        country: "",
        created: "",
        expire: "",
        comment: "",
        // table
        results: observedHtml(NO_VALUE, {
          select: "tbody",
          decodeHtml: (subtreeEl) => {
            const userSearchTotalInput = subtreeEl.querySelector(
              "input[name='users_search_total']",
            );
            const userSearchTotal = userSearchTotalInput
              ? parseInt(userSearchTotalInput.value)
              : 0;

            return {
              rowCount: Array.from(subtreeEl.querySelectorAll("tr")).length,
              userSearchTotal,
            };
          },
        }),
        results_placeholder: observedHtml(NO_VALUE),
        // tab controls
        error_message: "",
      },
      account_requests: {
        select_all: false,
        // keep track of whether select_all handler is changing selections, to
        // avoid recursive events
        selecting_all: false,
        selecting_one: false,
        // search
        search_query: "",
        // current tab filtering
        account_request_tab_label: "Requested",
        account_request_tab_selected_requested: true,
        account_request_tab_selected_pending: false,
        account_request_tab_selected_accepted: false,
        account_request_tab_selected_invalid_peer_contact: false,
        // table results handling
        count: 0,
        summary_total: 0,
        summary_requested: 0,
        summary_pending: 0,
        summary_accepted: 0,
        summary_invalid_peer_contact: 0,
        results: observedHtml(NO_VALUE, {
          select: "tbody",
          decodeHtml: (subtreeEl) => {
            const rowEls = Array.from(subtreeEl.querySelectorAll("tr"));

            const rowCount = rowEls.length;
            const resultRows = rowEls.map((rowEl) => {
              return {
                peer_dn: rowEl.querySelector('input[type="hidden"]').value,
                selected: rowEl.querySelector('input[type="checkbox"]').checked,
              };
            });
            return { rowCount, resultRows };
          },
        }),
        results_rows: observedArray(NO_VALUE, {
          definition: {
            accreq_id: NO_VALUE,
            selected: false,
          },
        }),
        results_placeholder: observedHtml(NO_VALUE),
        // tab controls
        error_message: "",
      },
      account_request_popup: {
        visible: false,
        viewed_account_request: observedHtml(NO_VALUE),
      },
      user_popup: {
        visible: false,
        viewed_user: observedHtml(NO_VALUE),
      },
    },
  };
})();

const MIGAPP_NAME = "admin";

function _decodeStorage(namespace) {
  try {
    let defaults = JSON.parse(localStorage.getItem(namespace));
    if (defaults["__app__"] === undefined) {
      defaults = { __app__: defaults };
    }
    return defaults;
  } catch {
    return null;
  }
}

export function bootstrap(root, options = {}) {
  let beforeunloadListener = null;

  return AppBase.bootstrap(AdminApp, root, {
    ...options,
    defaultState:
      options._overrideDefaults || _decodeStorage(`migapp-${MIGAPP_NAME}`),
    afterInitialization: (app) => {
      beforeunloadListener = () => app.onDestroy();
      window.addEventListener("beforeunload", beforeunloadListener);
    },
    beforeDestruction: (app) => {
      window.removeEventListener("beforeunload", beforeunloadListener);

      const item = JSON.stringify(app.state.serialize());
      try {
        localStorage.setItem(`migapp-${MIGAPP_NAME}`, item);
      } catch {
        // localStorage is not available
      }
    },
  });
}
