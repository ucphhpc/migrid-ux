import { AppBase, APP_COMPONENTS, APP_DEFINITION } from "../../lib/app.js";
import { Tabs } from "../../components/Tabs.js";
import {
  NO_VALUE,
  anyChangeValue,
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

  summaryRequest() {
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
        editNamespace.auth_access("");
        editNamespace.auth_access_error("");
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
        await this.searchRequest();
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
      auth_access: "",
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

  searchRequest() {
    const namespace = this.state.formState("account_requests");
    const includeColumns = ["full_name", "email"];

    for (const colName of AccountRequestsApp.CONST_ACCOUNT_REQUESTS_LISTING_COLNAMES) {
      const columnIsShown = namespace[`col_${colName}`];
      if (columnIsShown()) {
        includeColumns.push(colName);
      }
    }

    const requestOptions = {
      query: {
        query: namespace.search_query(),
        state: namespace.search_state(),
        fields: includeColumns,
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
          namespace.results_placeholder("Found no Account Requests.");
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
        this.summaryRequest();
        await this.searchRequest();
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
        this.summaryRequest();
        await this.searchRequest();
      })
      .catch((error) => {
        console.error(error);
      });
  }

  closeAccountRequestContextMenu() {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
  }

  accountRequestView(_detail, _namespace, _inputEl, accreqID) {
    console.log("accountRequestView", accreqID);
    this.closeAccountRequestContextMenu();

    let requestOptions = {
      method: "POST",
      data: { account_request_id: accreqID },
    };

    const csrfToken = this.getCsrfToken("POST", "/accountreqs/view");
    if (csrfToken) {
      requestOptions.data.csrf_token = csrfToken.csrf_token();
    }

    const namespace = this.state.formState("view_account_request");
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

  viewClose() {
    const namespace = this.state.formState("view_account_request");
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
        this.summaryRequest();
        await this.searchRequest();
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
    this.summaryRequest();
    // this is done implicitly inside _initializeAccountRequestsTable, by change
    // event handler being called when added, which may be a bug
    // this.searchRequest("");
    this._initializeAccountRequestsTable();
    this._initializeSearchStateHandling();
    this._initializeSummaryLabels();

    // Get the initial csrf tokens for the available operations
    this.refreshCsrfTokens();
  }

  _initializeSummaryLabel(stateEntry, labelEntry, label) {
    asObservable(stateEntry).addEventListener("change", () => {
      labelEntry(`${label} (${stateEntry()})`);
    });
  }

  _initializeSummaryLabels() {
    const namespace = this.state.formState("account_requests");
    this._initializeSummaryLabel(
      namespace.summary_total,
      namespace.summary_all_label,
      "All",
    );
    this._initializeSummaryLabel(
      namespace.summary_requested,
      namespace.summary_requested_label,
      "Requested",
    );
    this._initializeSummaryLabel(
      namespace.summary_pending,
      namespace.summary_pending_label,
      "Peer Pending",
    );
    this._initializeSummaryLabel(
      namespace.summary_accepted,
      namespace.summary_accepted_label,
      "Peer Accepted",
    );
    this._initializeSummaryLabel(
      namespace.summary_invalid_peer_contact,
      namespace.summary_invalid_peer_contact_label,
      "Invalid Peer Contact",
    );
  }

  _initializeSearchStateHandling() {
    const namespace = this.state.formState("account_requests");
    asObservable(namespace.search_state).addEventListener("change", () => {
      const state = namespace.search_state();
      namespace.account_request_state_selected_any(state == "");
      namespace.account_request_state_selected_requested(state == "requested");
      namespace.account_request_state_selected_pending(state == "pending");
      namespace.account_request_state_selected_accepted(state == "accepted");
    });
  }

  _initializeAccountRequestsTable() {
    const namespace = this.state.formState("account_requests");
    // update table when column selection is changed
    asObservable(namespace.changed_column).addEventListener("change", () => {
      namespace.results("");
      this.searchRequest();
    });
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
    },
    forms: {
      view_account_request: {
        viewed_account_request: observedHtml("<strong>hej</strong>"),
      },
      account_requests: {
        all: false,
        // column chooser
        show_toggles: false,
        // columns to show
        col_organization: true,
        col_country: false,
        col_state: false,
        col_peers_full_name: true,
        col_peers_email: true,
        col_comment: false,
        col_auth_access: false,
        col_created: true,
        changed_column: (state, namespace) => {
          return anyChangeValue([
            namespace.col_organization,
            namespace.col_country,
            namespace.col_state,
            namespace.col_peers_full_name,
            namespace.col_peers_email,
            namespace.col_comment,
            namespace.col_auth_access,
            namespace.col_created,
          ]);
        },
        // search
        search_query: "",
        search_state: "requested",
        // current state filtering
        account_request_state_selected_any: false,
        account_request_state_selected_requested: true,
        account_request_state_selected_pending: false,
        account_request_state_selected_accepted: false,
        // table results handling
        count: 0,
        summary_total: 0,
        summary_requested: 0,
        summary_pending: 0,
        summary_accepted: 0,
        summary_invalid_peer_contact: 0,
        summary_all_label: "All (?)",
        summary_requested_label: "Requested (?)",
        summary_pending_label: "Pending (?)",
        summary_accepted_label: "Accepted (?)",
        summary_invalid_peer_contact_label: "Invalid Peer Contact (?)",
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
        auth_access: "",
        auth_access_error: "",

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
