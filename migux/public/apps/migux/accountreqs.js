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

export class AccountRequestsApp extends AppBase {
  constructor(state, options) {
    super(state, options);
  }

  tableSettingsToggle(_, namespace) {
    namespace.show_toggles(!namespace.show_toggles());
  }

  accountRequestsSummaryRequest() {
    const namespace = this.state.formState("account_requests");
    const requestOptions = {
      headers: {
        "Content-Type": "application/json",
      },
    };

    this.request("/accountreqs/summary", requestOptions, namespace)
      .then(async (resp) => {
        const result = await resp.json();
        if (typeof result.error === "string" && result.error) {
          throw new Error(result.error);
        }

        namespace.summary_total(result.data.total);
        namespace.summary_requested(result.data.requested);
        namespace.summary_pending(result.data.pending);
        namespace.summary_accepted(result.data.accepted);
        namespace.summary_invalid_peer_contact(
          result.data.invalid_peer_contact,
        );
      })
      .catch(() => {
        // ignore
      });
  }

  createdUsersSummaryRequest() {
    const namespace = this.state.formState("created_users");
    const requestOptions = {
      headers: {
        "Content-Type": "application/json",
      },
    };

    this.request("/accountreqs/summary", requestOptions, namespace)
      .then(async (resp) => {
        const result = await resp.json();
        if (typeof result.error === "string" && result.error) {
          throw new Error(result.error);
        }

        namespace.summary_created(result.data.created);
      })
      .catch(() => {
        // ignore
      });
  }

  editCancel() {
    if (
      this.editDataChanged() &&
      !window.confirm(
        "There are unsaved changes, are you sure you want to cancel editing?",
      )
    )
      return;

    this.editClose();
  }

  editClose() {
    const namespace = this.state.namespace("__app__");
    const editNamespace = this.state.formState("edit_account_request");
    editNamespace.changed_old_data(null);
    namespace.edit_account_request_show(false);
  }

  editOpen(_, entry) {
    const namespace = this.state.namespace("__app__");

    const editNamespace = this.state.formState("edit_account_request");
    const accreq_id = entry.account_request_id();

    const requestOptions = {
      method: "POST",
      data: {
        account_request_id: accreq_id,
      },
    };

    const csrfToken = this.getCsrfToken("POST", "/accountreqs/fetch");
    if (csrfToken) {
      requestOptions.data.csrf_token = csrfToken.csrf_token();
    }

    this.request("/accountreqs/fetch", requestOptions, editNamespace)
      .then(async (resp) => {
        const result = await resp.json();
        if (typeof result.error === "string" && result.error) {
          throw new Error(result.error);
        }
        const data = result.data;

        editNamespace.account_request_id(accreq_id);
        editNamespace.full_name(data.full_name);
        editNamespace.full_name_error("");
        editNamespace.email(data.email);
        editNamespace.email_error("");
        editNamespace.peers_full_name(data.peers_full_name);
        editNamespace.peers_full_name_error("");
        editNamespace.peers_email(data.peers_email);
        editNamespace.peers_email_error("");
        editNamespace.comment(data.comment);
        editNamespace.comment_error("");
        editNamespace.unchanged(true);
        editNamespace.changed_old_data(this.editData()); // store data for change comparison

        namespace.edit_account_request_show(true);
      })
      .catch(() => {
        // ignore
      });
  }

  editSave() {
    const editNamespace = this.state.formState("edit_account_request");

    let requestOptions = {
      method: "POST",
      data: {
        account_request_id: editNamespace.account_request_id(),
        ...this.editData(),
      },
    };

    const csrfToken = this.getCsrfToken("POST", "/accountreqs/save");
    if (csrfToken) {
      requestOptions.data.csrf_token = csrfToken.csrf_token();
    }

    return this.request("/accountreqs/save", requestOptions)
      .then(async (res) => {
        const result = await res.json();
        if (typeof result.error === "string" && result.error) {
          throw new Error(result.error);
        }

        this.editClose();
        await this.accountRequestsRequest();
      })
      .catch((error) => {
        console.error(error);
      });
  }

  editData() {
    const editNamespace = this.state.formState("edit_account_request");

    return {
      full_name: editNamespace.full_name(),
      email: editNamespace.email(),
      peers_full_name: editNamespace.peers_full_name(),
      peers_email: editNamespace.peers_email(),
      comment: editNamespace.comment(),
    };
  }

  editInputChanged() {
    const editNamespace = this.state.formState("edit_account_request");
    if (editNamespace.changed_old_data() == null) {
      return; // currently initializing form state
    }

    editNamespace.unchanged(!this.editDataChanged());
  }

  editDataChanged() {
    const editNamespace = this.state.formState("edit_account_request");
    const oldData = editNamespace.changed_old_data();
    const currentData = this.editData();

    for (let key of Object.keys(oldData)) {
      if (currentData[key] != oldData[key]) {
        return true;
      }
    }

    return false;
  }

  userPopup(_detail, _namespace, _inputEl, uniqueId) {
    this.closeContextMenu();

    let requestOptions = {
      method: "POST",
      data: { user_unique_id: uniqueId },
    };

    const csrfToken = this.getCsrfToken("POST", "/accountreqs/users/view");
    if (csrfToken) {
      requestOptions.data.csrf_token = csrfToken.csrf_token();
    }

    const namespace = this.state.formState("user_popup");
    return this.request("/accountreqs/users/view", requestOptions)
      .then(async (res) => {
        const result = await res.text();
        namespace.viewed_user(result);
        this.rebind(namespace, "html", "viewed_user");
      })
      .catch((error) => {
        namespace.viewed_user("");
        console.error(error);
      });
  }

  userPopupClose() {
    const namespace = this.state.formState("user_popup");
    namespace.viewed_user("");
  }

  userResetTwoFactorKey() {
    this.closeContextMenu();
    window.alert(`User reset two-factor key not yet implemented`);
  }

  createdUsersRequest() {
    const namespace = this.state.formState("created_users");

    const requestOptions = {};

    namespace.results("");
    namespace.results_placeholder("Fetching created user accounts...");

    this.request("/accountreqs/users", requestOptions, namespace)
      .then(async (resp) => {
        const html = await resp.text();
        const { rowCount } = namespace.results(html);
        namespace.count(rowCount);
        if (rowCount === 0) {
          namespace.results_placeholder("Found no created user accounts.");
        } else {
          namespace.results_placeholder("");
          this.rebind(namespace, "html", "results");
        }
      })
      .catch((error) => {
        namespace.results_placeholder(error.message);
      });
  }

  accountRequestsRequest() {
    const namespace = this.state.formState("account_requests");

    const requestOptions = {
      query: {
        query: namespace.search_query(),
        state: this.searchState(),
      },
    };

    namespace.results("");
    namespace.results_placeholder("Fetching account requests...");

    this.request("/accountreqs/", requestOptions, namespace)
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

  accountRequestsSelectAll({ value: selectedValue }, namespace) {
    for (const item of namespace.results_rows()) {
      item.selected(selectedValue);
    }
  }

  getSelectedAccountRequestIDs(namespace) {
    const resultsRows = namespace.results_rows();
    const selected = [];
    for (const entry of resultsRows) {
      if (entry.selected()) {
        selected.push(entry.account_request_id());
      }
    }
    return selected;
  }

  async refreshCsrfTokens({
    requests = AccountRequestsApp.CONST_STATE_CHANGE_REQUESTS,
  } = {}) {
    const namespace = this.state.namespace("__app__");

    const requestOptions = {
      query: {
        requests: requests,
      },
    };

    return this.request("/accountreqs/csrf_tokens", requestOptions, namespace)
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
    const account_request_ids = this.getSelectedAccountRequestIDs(namespace);
    if (account_request_ids.length === 0) {
      return;
    }

    let requestOptions = {
      method: "POST",
      data: { account_request_ids: account_request_ids },
    };
    const csrfToken = this.getCsrfToken("POST", "/accountreqs/forward");
    if (csrfToken) {
      requestOptions.data.csrf_token = csrfToken.csrf_token();
    }
    return this.request("/accountreqs/forward", requestOptions)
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
        console.error(error);
      });
  }

  createUserRequest() {
    const namespace = this.state.formState("account_requests");
    const account_request_ids = this.getSelectedAccountRequestIDs(namespace);
    if (account_request_ids.length === 0) {
      return;
    }

    let requestOptions = {
      method: "POST",
      data: { account_request_ids: account_request_ids },
    };

    const csrfToken = this.getCsrfToken("POST", "/accountreqs/create_user");

    if (csrfToken) {
      requestOptions.data.csrf_token = csrfToken.csrf_token();
    }

    return this.request("/accountreqs/create_user", requestOptions)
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
        console.error(error);
      });
  }

  closeContextMenu() {
    if (document.activeElement !== null) {
      document.activeElement.blur();
    }
  }

  accountRequestPopup(_detail, _namespace, _inputEl, accreqID) {
    this.closeContextMenu();

    let requestOptions = {
      method: "POST",
      data: { account_request_id: accreqID },
    };

    const csrfToken = this.getCsrfToken("POST", "/accountreqs/view");
    if (csrfToken) {
      requestOptions.data.csrf_token = csrfToken.csrf_token();
    }

    const namespace = this.state.formState("account_request_popup");
    return this.request("/accountreqs/view", requestOptions)
      .then(async (res) => {
        const result = await res.text();
        namespace.viewed_account_request(result);
        this.rebind(namespace, "html", "viewed_account_request");
      })
      .catch((error) => {
        namespace.viewed_account_request("");
        console.error(error);
      });
  }

  accountRequestPopupClose() {
    const namespace = this.state.formState("account_request_popup");
    namespace.viewed_account_request("");
  }

  rejectRequest() {
    const namespace = this.state.formState("account_requests");
    const account_request_ids_to_remove =
      this.getSelectedAccountRequestIDs(namespace);
    if (account_request_ids_to_remove.length === 0) {
      return;
    }

    let requestOptions = {
      method: "POST",
      data: { account_request_ids: account_request_ids_to_remove },
    };

    const csrfToken = this.getCsrfToken("POST", "/accountreqs/reject");
    if (csrfToken) {
      requestOptions.data.csrf_token = csrfToken.csrf_token();
    }

    return this.request("/accountreqs/reject", requestOptions)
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
        console.error(error);
      });
  }

  tooltipHide(_details, _namespace, element) {
    const elem = element.querySelector(".MiguxTooltip");
    if (!elem) {
      console.error("cannot toggle non-existing tooltip");
      return;
    }

    elem.style.display = "none";
  }

  tooltipShow(_details, _namespace, element) {
    const elem = element.querySelector(".MiguxTooltip");
    if (!elem) {
      console.error("cannot toggle non-existing tooltip");
      return;
    }

    elem.style.display = "";
  }

  onInitialize() {
    this.accountRequestsSummaryRequest();
    this.createdUsersSummaryRequest();
    // this is done implicitly inside _initializeAccountRequestsTable, by change
    // event handler being called when added, which may be a bug
    // this.accountRequestsRequest("");
    this.createdUsersRequest();
    this._initializeSearchStateHandling();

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
        return "Invalid Peer Contact";
      default:
        return "Unknown";
    }
  }

  _initializeSearchStateHandling() {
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

        this.accountRequestsRequest();
      },
    );
  }
}

AccountRequestsApp.CONST_ACCOUNT_REQUESTS_LISTING_COLNAMES = [
  "organization",
  "country",
  "state",
  "peers_full_name",
  "peers_email",
  "comment",
  "created",
];

AccountRequestsApp.CONST_STATE_CHANGE_REQUESTS = [
  "method=POST&operation=/accountreqs/create_user",
  "method=POST&operation=/accountreqs/view",
  "method=POST&operation=/accountreqs/users/view",
  "method=POST&operation=/accountreqs/fetch",
  "method=POST&operation=/accountreqs/forward",
  "method=POST&operation=/accountreqs/reject",
  "method=POST&operation=/accountreqs/save",
];

export const App = AccountRequestsApp;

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

  AccountRequestsApp[APP_COMPONENTS] = [Tabs];
  AccountRequestsApp[APP_DEFINITION] = {
    __app__: {
      ...makeCsrfTokenState(),
      disable_close: (state) => {
        const observing = new Set();
        for (const [, formNamespace] of Object.entries(state.forms)) {
          observing.add(formNamespace.submitted);
        }
        return computedValue(_someTruthyValue, observing);
      },
      disable_edit_close: false,
      edit_account_request_show: false,
      selected_tab_index: 1,
    },
    forms: {
      created_users: {
        count: 0,
        summary_created: 0,
        results: observedHtml(NO_VALUE, {
          select: "tbody",
          decodeHtml: (subtreeEl) => ({
            rowCount: Array.from(subtreeEl.querySelectorAll("tr")).length,
          }),
        }),
        results_placeholder: observedHtml(NO_VALUE),
      },
      account_request_popup: {
        viewed_account_request: observedHtml(NO_VALUE),
      },
      user_popup: {
        viewed_user: observedHtml(NO_VALUE),
      },
      account_requests: {
        select_all: false,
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
            account_request_id: NO_VALUE,
            selected: false,
          },
        }),
        results_placeholder: observedHtml(NO_VALUE),
      },
      edit_account_request: {
        account_request_id: null,

        full_name: "",
        full_name_error: "",
        email: "",
        email_error: "",
        peers_full_name: "",
        peers_full_name_error: "",
        peers_email: "",
        peers_email_error: "",
        comment: "",
        comment_error: "",

        unchanged: true,
        changed_old_data: null,
      },
    },
  };
})();

const MIGAPP_NAME = "accountreqs";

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

  return AppBase.bootstrap(AccountRequestsApp, root, {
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
