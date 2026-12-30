/*
# --- BEGIN_HEADER ---
#
# admin.test.js - dual licensed source code file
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
import * as sinon from "sinon";

import {
  assertTrue,
  assertFalse,
  assertEqual,
  assertNotEqual,
} from "../../support/assertions.js";
import { browserHooksEach, grabBrowserGlobals } from "../../support/browser.js";
import { parseHtmlFromString } from "../../support/dom.js";
import { loadTextualFixture, loadPublicFile } from "../../support/files.js";
import { AppBase } from "../../../lib/app.js";
import { createNamespacedState as createState } from "../../../lib/state.js";
import { bootstrap, AdminApp } from "../../../public/apps/migux/admin.js";
import { makeFakeFetch } from "./fakefetch.js";

const FETCH_ACCREQ_SUMMARY_RESULT = {
  summary: {
    total: 10,
    invalid_peer_contact: 1,
    requested: 3,
    peer_pending: 3,
    peer_accepted: 3,
  },
};

const FETCH_USER_SUMMARY_RESULT = {
  summary: {
    total: 30,
  },
};

const FETCH_USERS_TABLE_LIMIT_10_OFFSET_0_HTML = await loadTextualFixture(
  "admin/fragment_users_table_limit_10_offset_0.html",
);

const FETCH_USERS_TABLE_LIMIT_10_OFFSET_10_HTML = await loadTextualFixture(
  "admin/fragment_users_table_limit_10_offset_10.html",
);

const FETCH_USERS_TABLE_LIMIT_10_OFFSET_20_HTML = await loadTextualFixture(
  "admin/fragment_users_table_limit_10_offset_20.html",
);

const FETCH_USERS_TABLE_LIMIT_25_OFFSET_0_HTML = await loadTextualFixture(
  "admin/fragment_users_table_limit_25_offset_0.html",
);

const FETCH_USERS_TABLE_LIMIT_25_OFFSET_25_HTML = await loadTextualFixture(
  "admin/fragment_users_table_limit_25_offset_25.html",
);

const FETCH_USER_POPUP_HTML = await loadTextualFixture(
  "admin/fragment_user_popup.html",
);

const FETCH_TABLE_EMPTY_HTML = await loadTextualFixture(
  "admin/fragment_table_empty.html",
);

const FETCH_ACCREQS_REQUESTED_HTML = await loadTextualFixture(
  "admin/fragment_accreq_table_requested.html",
);

const FETCH_ACCREQS_PENDING_HTML = await loadTextualFixture(
  "admin/fragment_accreq_table_pending.html",
);

const FETCH_ACCREQS_ACCEPTED_HTML = await loadTextualFixture(
  "admin/fragment_accreq_table_accepted.html",
);

const FETCH_ACCREQS_INVALID_PEER_CONTACT_HTML = await loadTextualFixture(
  "admin/fragment_accreq_table_invalid_peer_contact.html",
);

const FETCH_ACCREQ_POPUP_HTML = await loadTextualFixture(
  "admin/fragment_accreq_popup.html",
);

/**
 * Fetches text content of a tree of nodes, skipping hidden nodes.
 * @param {Node} elem
 */
function visibleTextContent(elem) {
  if (elem.nodeType == 3) {
    // 3 == Node.TEXT_NODE
    return elem.textContent;
  }

  if (window.getComputedStyle(elem)?.display == "none") {
    return "";
  }

  let childText = "";
  for (let child of elem.childNodes) {
    childText += visibleTextContent(child);
  }

  return childText;
}

function fetchJSON(json) {
  return {
    ok: true,
    headers: new Map([["content-type", "application/json"]]),
    json: async () => json,
  };
}

function fetchHTML(html) {
  return {
    ok: true,
    headers: new Map([["content-type", "text/html"]]),
    text: async () => html,
  };
}

function fetchError(error) {
  return {
    ok: false,
    headers: new Map([["content-type", "application/json"]]),
    json: async () => ({
      error: error,
    }),
  };
}

function arrangeAppInstance(options = { fetch: null }) {
  let fetch = options.fetch;
  if (fetch === null) {
    fetch = makeFakeFetch({
      body: FETCH_ACCREQS_REQUESTED_HTML,
    });
  }

  const state = createState(AppBase.definition(AdminApp));
  const appNamespace = state.namespace("__app__");
  const accountRequestsNamespace = state.formState("account_requests");
  const instance = new AdminApp(state, { _fetch: fetch });
  return { instance, state, appNamespace, accountRequestsNamespace, fetch };
}

/**
 * Helper function to easily lift a value to an async value, equal to creating a
 * resolving promise.
 * @template T The type of the given value.
 * @param {T} value The value to lift.
 * @returns Promise<T> A promise that resolves to the given value.
 */
async function resolve(value) {
  return value;
}

/**
 * Options for the awaitResult function.
 * @typedef AwaitResultOptions
 * @property {number} timeout
 * @property {number} interval
 */

/**
 * Await a result, calling resultFn every interval, and resolving the
 * return value if it returns non-null. Rejects if the timeout expires.
 * @template T The type of the value returned by resultFn.
 * @param {() => T | null} resultFn
 * @param {AwaitResultOptions} options
 * @returns {Promise<T>) The result value returned before the timeout expired.
 */
function awaitResult(
  resultFn,
  timeout = 1000,
  interval = 10,
  error = "awaitResult timeout",
) {
  const startNow = Date.now();
  return new Promise((resolve, reject) => {
    const intervalHandle = setInterval(() => {
      const elapsed = Date.now() - startNow;

      if (elapsed > timeout) {
        reject(new Error(error));
        clearInterval(intervalHandle);
        return;
      }

      const res = resultFn();
      if (res !== null) {
        resolve(res);
        clearInterval(intervalHandle);
      }
    }, interval);
  });
}

/**
 * Query an element, and return it if found within the given timeout.
 * @param {string} selectors
 * @param {number} timeout
 * @returns The first element matched by the query selector.
 */
function awaitQuerySelector(selectors, timeout = 1000) {
  return awaitResult(
    () => {
      return document.querySelector(selectors);
    },
    timeout,
    undefined,
    `awaitQuerySelectorTextContent("${selectors}") timed out`,
  );
}

/**
 * Query an element, and return its textContent if found within the given
 * timeout.
 * @param {string} selectors
 * @param {string?} expected if specified check that textContent matches
 * @param {number} timeout
 * @returns The first element matched by the query selector.
 */
function awaitQuerySelectorTextContent(
  selectors,
  expected = null,
  timeout = 1000,
) {
  return awaitResult(
    () => {
      const elem = document.querySelector(selectors);
      const textContent = elem?.textContent;
      if (expected !== null && textContent?.trim() == expected) {
        return textContent;
      }
      return textContent || null;
    },
    timeout,
    undefined,
    `awaitQuerySelectorTextContent("${selectors}") timed out`,
  );
}

/**
 * Query an element, and return true if _not_ found within the given timeout.
 * @param {string} selectors
 * @param {number} timeout
 * @returns The first element matched by the query selector.
 */
function awaitNotQuerySelector(selectors, timeout = 1000) {
  return awaitResult(
    () => {
      const match = document.querySelector(selectors);
      if (match !== null) {
        return null;
      } else {
        return true;
      }
    },
    timeout,
    undefined,
    `awaitNotQuerySelector("${selectors}") timed out`,
  );
}

/**
 * Query all elements, and return them if found within the given timeout.
 * @param {string} selectors
 * @param {number} timeout
 * @returns The first element matched by the query selector.
 */
function awaitQuerySelectorAll(selectors, timeout = 1000) {
  return awaitResult(
    () => {
      const res = document.querySelectorAll(selectors);
      if (res.length > 0) {
        return res;
      } else {
        return null;
      }
    },
    timeout,
    undefined,
    `awaitQuerySelectorAll("${selectors}") timed out`,
  );
}

describe("apps/admin", function () {
  before(async function () {
    // Disable the refreshCsrfTokens that is for instance used during initialization
    // We are not testing the csrf token functionality here.
    sinon.stub(AdminApp.prototype, "refreshCsrfTokens");
  });

  browserHooksEach(this);

  it("should allow being closed when there are no submissions", () => {
    const state = createState(AppBase.definition(AdminApp));

    assertFalse(state.namespace("__app__").disable_close());
  });

  describe("when issuing a search request", () => {
    it("should issue a request for an empty search term", async function () {
      const { instance, fetch } = arrangeAppInstance();

      await instance.accountRequestsRequest();

      assertTrue(fetch.calledOnce);
      const queryParams = fetch.getCallQueryArgs(0);
      assertEqual(queryParams.query, "");
    });

    describe("and requested tab is selected", () => {
      it("should issue a request with requested state", async function () {
        const { instance, fetch, appNamespace } = arrangeAppInstance();

        appNamespace.selected_tab_index(1);

        await instance.accountRequestsRequest();

        assertTrue(fetch.calledOnce);
        const queryParams = fetch.getCallQueryArgs(0);
        assertEqual(queryParams.state, "requested");
      });
    });

    describe("and pending tab is selected", () => {
      it("should issue a request with pending state", async function () {
        const { instance, fetch, appNamespace } = arrangeAppInstance();

        appNamespace.selected_tab_index(2);

        await instance.accountRequestsRequest();

        assertTrue(fetch.calledOnce);
        const queryParams = fetch.getCallQueryArgs(0);
        assertEqual(queryParams.state, "pending");
      });
    });

    describe("and accepted tab is selected", () => {
      it("should issue a request with accepted state", async function () {
        const { instance, fetch, appNamespace } = arrangeAppInstance();

        appNamespace.selected_tab_index(3);

        await instance.accountRequestsRequest();

        assertTrue(fetch.calledOnce);
        const queryParams = fetch.getCallQueryArgs(0);
        assertEqual(queryParams.state, "accepted");
      });
    });
  });

  describe("when changing tab", () => {
    let namespace;
    let appNamespace;

    beforeEach(() => {
      const arranged = arrangeAppInstance();
      arranged.instance._initializeTabChangedHandling();
      namespace = arranged.accountRequestsNamespace;
      appNamespace = arranged.appNamespace;
    });

    describe("to requested", () => {
      it("it updates expected indicators", () => {
        appNamespace.selected_tab_index(1);
        assertTrue(namespace.account_request_tab_selected_requested());
        assertFalse(namespace.account_request_tab_selected_pending());
        assertFalse(namespace.account_request_tab_selected_accepted());
      });
    });

    describe("to pending", () => {
      it("it updates expected indicators", () => {
        appNamespace.selected_tab_index(2);
        assertFalse(namespace.account_request_tab_selected_requested());
        assertTrue(namespace.account_request_tab_selected_pending());
        assertFalse(namespace.account_request_tab_selected_accepted());
      });
    });

    describe("to accepted", () => {
      it("it updates expected indicators", () => {
        appNamespace.selected_tab_index(3);
        assertFalse(namespace.account_request_tab_selected_requested());
        assertFalse(namespace.account_request_tab_selected_pending());
        assertTrue(namespace.account_request_tab_selected_accepted());
      });
    });
  });

  describe("when bound", function () {
    let appHtml;

    before(async function () {
      const appFileHtml = await loadPublicFile("public/apps/migux/admin.html");
      const dom = await parseHtmlFromString(appFileHtml);
      const scriptEls = dom.querySelectorAll("script");
      for (const scriptEl of scriptEls) {
        scriptEl.parentNode.removeChild(scriptEl);
      }
      appHtml = dom.body.innerHTML.trim();
    });

    /** @type {Document} */
    let document;
    let window;

    browserHooksEach(this);

    beforeEach(() => {
      ({ window, document } = grabBrowserGlobals());
      const rootEl = document.body;
      rootEl.dataset.migrole = "app";
      rootEl.dataset.migapp = "admin";
      rootEl.innerHTML = appHtml;
    });

    it("should close itself on click of the x icon", () => {
      bootstrap(document.body);
      const closeIconEl = document.querySelector(".modal-close");

      closeIconEl.dispatchEvent(new window.MouseEvent("click"));

      assertEqual(document.body.children.length, 0);
    });

    it("should close itself on click of the close button", () => {
      bootstrap(document.body);
      const closeIconEl = document.querySelector(".modal-footer .btn");

      closeIconEl.dispatchEvent(new window.MouseEvent("click"));

      assertEqual(document.body.children.length, 0);
    });

    it("should show a placeholder with no search", () => {
      bootstrap(document);

      const tbodyEl = document.querySelector(
        '[data-bind-observe-html="results"]',
      );
      assertEqual(tbodyEl.children.length, 0);
      const placeholderEl = document.querySelector(
        '[data-bind-observe-html="results_placeholder"]',
      );
      assertNotEqual(placeholderEl, null);
      assertEqual(placeholderEl.style.display, "");
    });

    it("should toggle submitted when searching", async function () {
      const app = bootstrap(document);
      app._fetch = makeFakeFetch({ body: FETCH_ACCREQS_REQUESTED_HTML });
      const accountRequestsRequestSpy = sinon.spy(
        app,
        "accountRequestsRequest",
      );
      const namespace = app.state.formState("account_requests");

      const queryEl = document.querySelector("#account_requests_query");
      queryEl.value = "foo";
      queryEl.dispatchEvent(new window.InputEvent("input"));
      queryEl.dispatchEvent(
        new window.KeyboardEvent("keyup", { key: "Enter" }),
      );

      assertTrue(namespace.submitted());

      await accountRequestsRequestSpy.returnValues[0];

      assertFalse(namespace.submitted());
    });

    describe("when initializing", () => {
      const fetch = sinon.stub();

      beforeEach(() => {
        fetch.reset();
        fetch
          .onCall(0)
          .returns(resolve(fetchJSON(FETCH_ACCREQ_SUMMARY_RESULT)));
        fetch.onCall(1).returns(resolve(fetchJSON(FETCH_USER_SUMMARY_RESULT)));
        fetch
          .onCall(2)
          .returns(
            resolve(fetchHTML(FETCH_USERS_TABLE_LIMIT_10_OFFSET_0_HTML)),
          );
        fetch
          .onCall(3)
          .returns(resolve(fetchHTML(FETCH_ACCREQS_REQUESTED_HTML)));
      });

      it("fetches account requests summary", async function () {
        bootstrap(document, { _fetch: fetch });

        assertEqual(fetch.callCount, 4);
        assertEqual(fetch.getCall(0).args, [
          "/admin/accountreqs/summary",
          {
            method: "GET",
            headers: { "Content-Type": "application/json" },
            body: undefined,
          },
        ]);
      });

      it("fetches users summary", async function () {
        bootstrap(document, { _fetch: fetch });

        assertEqual(fetch.callCount, 4);
        assertEqual(fetch.getCall(1).args, [
          "/admin/users/summary",
          {
            method: "GET",
            headers: { "Content-Type": "application/json" },
            body: undefined,
          },
        ]);
      });

      it("fetches users", async function () {
        bootstrap(document, { _fetch: fetch });

        assertEqual(fetch.callCount, 4);
        assertEqual(fetch.getCall(2).args, [
          "/admin/users/table?offset=0&limit=10",
          { method: "GET" },
        ]);
      });

      it("fetches requested account requests", async function () {
        bootstrap(document, { _fetch: fetch });

        assertEqual(fetch.callCount, 4);
        assertEqual(fetch.getCall(3).args, [
          "/admin/accountreqs/table?query=&state=requested",
          { method: "GET" },
        ]);
      });
    });

    describe("when initialized", () => {
      const fetch = sinon.stub();

      beforeEach(() => {
        fetch.reset();
        fetch
          .onCall(0)
          .returns(resolve(fetchJSON(FETCH_ACCREQ_SUMMARY_RESULT)));
        fetch.onCall(1).returns(resolve(fetchJSON(FETCH_USER_SUMMARY_RESULT)));
        fetch
          .onCall(2)
          .returns(
            resolve(fetchHTML(FETCH_USERS_TABLE_LIMIT_10_OFFSET_0_HTML)),
          );
        fetch
          .onCall(3)
          .returns(resolve(fetchHTML(FETCH_ACCREQS_REQUESTED_HTML)));

        bootstrap(document, { _fetch: fetch });
      });

      describe("when listing created users", () => {
        beforeEach(() => {
          const tab = document.querySelector(
            "ul.Tabs > li.TabsItem:nth-child(1)",
          );
          assertEqual(tab.textContent, "Created");

          tab.click();
        });

        it("has active tab", () => {
          const tab = document.querySelector(
            "ul.Tabs > li.TabsItem:nth-child(1)",
          );
          assertEqual(tab.textContent, "Created");
          assertTrue(tab.classList.contains("TabsItem--active"));
        });

        it("displays tab heading interval", async function () {
          const headingEl = document.querySelector(
            "form[name='created_users'] > h5",
          );
          // normalize whitespace caused by nested elements
          const headingText = headingEl.textContent
            .split(" ")
            .map((s) => s.trim())
            .filter((s) => s)
            .join(" ");

          const expected =
            "Created user accounts (1 to 10 of 30 found, and 30 total)";
          // we don't want to assert the tooltip, so we slice to the
          // expected prefix
          const actual = headingText.slice(0, expected.length);
          assertEqual(actual, expected);
        });

        it("can view user popup", async function () {
          fetch.onCall(4).returns(resolve(fetchHTML(FETCH_USER_POPUP_HTML)));

          const firstRow = await awaitQuerySelector(
            "table#created_users_table > tbody > tr",
          );
          const userPopupButton = firstRow.querySelector(
            "ul.row-menu > li > button[data-bind-onclick='userPopup']",
          );
          userPopupButton.click();
          const userPopupItems = Array.from(
            await awaitQuerySelectorAll(
              "form[name='user_popup'] > div > div .modal-body.view > dl > *",
            ),
          );

          // create an object with the popup labels as keys, and the popup
          // values as values
          const actual = {};
          for (let i = 0; i < userPopupItems.length - 1; i += 2) {
            actual[userPopupItems[i].textContent] =
              userPopupItems[i + 1].textContent.trim();
          }

          const expected = {
            "User unique ID":
              "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
            "Full name": "Anders Andersen",
            "E-mail": "aa@au.dk",
            Organization: "Aarhus Universitet",
            "Organizational unit": "Antropologisk Enhed",
            Country: "DK",
            State: "NA",
            Locality: "",
            "Created at": "2024/09/27 13:00",
            "Expires at": "",
            "Distinguished name":
              "/C=DK/ST=NA/L=NA/O=Aarhus Universitet/OU=NA/CN=Anders Andersen/emailAddress=aa@au.dk",
            "OpenID names": "openid1, openid2",
            Comment: "a comment about user a",
            Roles: "",
          };
          assertEqual(userPopupButton.textContent, "View user");
          assertEqual(
            JSON.stringify(actual, null, 2),
            JSON.stringify(expected, null, 2),
          );
          const expectedQueryParams = new URLSearchParams({
            user_dn:
              "/C=DK/ST=NA/L=NA/O=Aarhus Universitet/OU=NA/CN=Anders Andersen/emailAddress=aa@au.dk",
          });
          assertEqual(fetch.getCall(4).args, [
            `/admin/users/popup?${expectedQueryParams.toString()}`,
            { method: "GET" },
          ]);
        });

        it("can close user popup", async function () {
          fetch.onCall(4).returns(resolve(fetchHTML(FETCH_USER_POPUP_HTML)));

          const firstRow = await awaitQuerySelector(
            "table#created_users_table > tbody > tr",
          );
          const popupButton = firstRow.querySelector(
            "ul.row-menu > li > button[data-bind-onclick='userPopup']",
          );
          popupButton.click();
          const closeButton = await awaitQuerySelector(
            "form[name='user_popup'] > div > div .modal-footer > button",
          );
          assertEqual(closeButton.textContent.trim(), "Close");
          closeButton.click();

          // wait for user popup to be gone
          await awaitNotQuerySelector(
            "form[name='user_popup'] > div > div > *",
          );
          const popupContainer = document.querySelector(
            "form[name='user_popup'] > div > div",
          );

          assertEqual(popupContainer.parentElement.style.display, "none");
          assertEqual(popupContainer.childElementCount, 0);
        });

        it("displays user popup error", async function () {
          fetch
            .onCall(4)
            .returns(resolve(fetchError("error fetching user popup")));

          const firstRow = await awaitQuerySelector(
            "table#created_users_table > tbody > tr",
          );
          const popupButton = firstRow.querySelector(
            "ul.row-menu > li > button[data-bind-onclick='userPopup']",
          );
          popupButton.click();
          const errorMessage = await awaitQuerySelectorTextContent(
            "form[name='created_users'] .tab-actions__error",
          );
          const popupContainer = document.querySelector(
            "form[name='user_popup'] > div > div",
          );

          assertEqual(errorMessage, "error fetching user popup");
          assertEqual(popupContainer.childElementCount, 0);
        });

        describe("when searching", () => {
          /**
           * @type HTMLElement
           */
          let createdUsersForm, createdUsersRefresh;

          beforeEach(async () => {
            fetch
              .onCall(4)
              .returns(
                resolve(fetchHTML(FETCH_USERS_TABLE_LIMIT_10_OFFSET_0_HTML)),
              );
            createdUsersForm = document.querySelector(
              "form[name='created_users']",
            );
            createdUsersRefresh = createdUsersForm.querySelector(
              "button[data-bind-onclick='createdUsersRequest']",
            );
          });

          it("adds full_name to query", async () => {
            const fullNameInput = createdUsersForm.querySelector(
              "input[name='full_name']",
            );
            fullNameInput.value = "full name query";
            fullNameInput.dispatchEvent(new window.InputEvent("input"));
            createdUsersRefresh.click();

            const fetchArgs = await awaitResult(
              () => fetch.getCall(4)?.args || null,
            );

            assertEqual(fetchArgs, [
              "/admin/users/table?offset=0&limit=10&full_name=full+name+query",
              { method: "GET" },
            ]);
          });

          it("adds email to query", async () => {
            const emailInput = createdUsersForm.querySelector(
              "input[name='email']",
            );
            emailInput.value = "email query";
            emailInput.dispatchEvent(new window.InputEvent("input"));
            createdUsersRefresh.click();

            const fetchArgs = await awaitResult(
              () => fetch.getCall(4)?.args || null,
            );

            assertEqual(fetchArgs, [
              "/admin/users/table?offset=0&limit=10&email=email+query",
              { method: "GET" },
            ]);
          });

          it("adds organization to query", async () => {
            const organizationInput = createdUsersForm.querySelector(
              "input[name='organization']",
            );
            organizationInput.value = "organization query";
            organizationInput.dispatchEvent(new window.InputEvent("input"));
            createdUsersRefresh.click();

            const fetchArgs = await awaitResult(
              () => fetch.getCall(4)?.args || null,
            );

            assertEqual(fetchArgs, [
              "/admin/users/table?offset=0&limit=10&organization=organization+query",
              { method: "GET" },
            ]);
          });

          it("adds country to query", async () => {
            const countryInput = createdUsersForm.querySelector(
              "input[name='country']",
            );
            countryInput.value = "country query";
            countryInput.dispatchEvent(new window.InputEvent("input"));
            createdUsersRefresh.click();

            const fetchArgs = await awaitResult(
              () => fetch.getCall(4)?.args || null,
            );

            assertEqual(fetchArgs, [
              "/admin/users/table?offset=0&limit=10&country=country+query",
              { method: "GET" },
            ]);
          });

          it("adds created to query", async () => {
            const createdInput = createdUsersForm.querySelector(
              "input[name='created']",
            );
            createdInput.value = "2026-01-01";
            createdInput.dispatchEvent(new window.InputEvent("input"));
            createdUsersRefresh.click();

            const fetchArgs = await awaitResult(
              () => fetch.getCall(4)?.args || null,
            );

            assertEqual(fetchArgs, [
              "/admin/users/table?offset=0&limit=10&created=2026-01-01",
              { method: "GET" },
            ]);
          });

          it("adds expire to query", async () => {
            const expireInput = createdUsersForm.querySelector(
              "input[name='expire']",
            );
            expireInput.value = "2026-01-01";
            expireInput.dispatchEvent(new window.InputEvent("input"));
            createdUsersRefresh.click();

            const fetchArgs = await awaitResult(
              () => fetch.getCall(4)?.args || null,
            );

            assertEqual(fetchArgs, [
              "/admin/users/table?offset=0&limit=10&expire=2026-01-01",
              { method: "GET" },
            ]);
          });

          it("adds comment to query", async () => {
            const commentInput = createdUsersForm.querySelector(
              "input[name='comment']",
            );
            commentInput.value = "comment query";
            commentInput.dispatchEvent(new window.InputEvent("input"));
            createdUsersRefresh.click();

            const fetchArgs = await awaitResult(
              () => fetch.getCall(4)?.args || null,
            );

            assertEqual(fetchArgs, [
              "/admin/users/table?offset=0&limit=10&comment=comment+query",
              { method: "GET" },
            ]);
          });
        });

        describe("when paginating", () => {
          /** @type HTMLElement */
          let paginationNav;

          this.beforeEach(() => {
            paginationNav = document.getElementById(
              "created_users_table_pagination",
            );
          });

          it("contains expected page items", async function () {
            const pageLinks = paginationNav.querySelectorAll(
              "li.page-item > button.page-link",
            );

            assertEqual(pageLinks.length, 5);
            for (let [idx, expected] of [
              [0, "«"],
              [1, "1"],
              [2, "2"],
              [3, "3"],
              [4, "»"],
            ]) {
              assertEqual(pageLinks[idx].innerHTML.trim(), expected);
            }
          });

          describe("when navigating to first page", () => {
            // already on first page

            it("disables previous button", async function () {
              const prevBtn = paginationNav.querySelector(
                "li.page-prev > button",
              );

              assertTrue(prevBtn.disabled);
              assertTrue(prevBtn.classList.contains("disabled"));
            });

            it("enables next button", async function () {
              const nextBtn = paginationNav.querySelector(
                "li.page-next > button",
              );

              assertFalse(nextBtn.disabled);
              assertFalse(nextBtn.classList.contains("disabled"));
            });
          });

          describe("when navigating to last page", () => {
            beforeEach(async function () {
              fetch
                .onCall(4)
                .returns(
                  resolve(fetchHTML(FETCH_USERS_TABLE_LIMIT_10_OFFSET_20_HTML)),
                );

              // find and click last page button
              const lastPageLis = paginationNav.querySelectorAll(
                "li.page-item:not(.page-prev,.page-next)",
              );
              const lastPageButton =
                lastPageLis[lastPageLis.length - 1].querySelector("button");
              lastPageButton.click();

              // await expected row being visible
              await awaitQuerySelectorTextContent(
                "table#created_users_table > tbody > tr > td",
                "Ursula Underwood",
              );
            });

            it("performs expected request", async function () {
              assertEqual(fetch.getCall(4).args, [
                "/admin/users/table?offset=20&limit=10",
                { method: "GET" },
              ]);
            });

            it("enables previous button", async function () {
              const prevBtn = paginationNav.querySelector(
                "li.page-prev > button",
              );

              assertFalse(prevBtn.disabled);
              assertFalse(prevBtn.classList.contains("disabled"));
            });

            it("disables next button", async function () {
              const nextBtn = paginationNav.querySelector(
                "li.page-next > button",
              );

              assertTrue(nextBtn.disabled);
              assertTrue(nextBtn.classList.contains("disabled"));
            });
          });

          describe("when going to next page", () => {
            let nextPageButton;

            beforeEach(async function () {
              fetch
                .onCall(4)
                .returns(
                  resolve(fetchHTML(FETCH_USERS_TABLE_LIMIT_10_OFFSET_10_HTML)),
                );

              fetch
                .onCall(5)
                .returns(
                  resolve(fetchHTML(FETCH_USERS_TABLE_LIMIT_10_OFFSET_20_HTML)),
                );

              // find and click next page button
              const nextPageLi = paginationNav.querySelector(
                "li.page-item.page-next",
              );
              nextPageButton = nextPageLi.querySelector("button");
              nextPageButton.click();

              // await expected row being visible
              await awaitQuerySelectorTextContent(
                "table#created_users_table > tbody > tr > td",
                "Kevin King",
              );
            });

            it("performs expected request", async function () {
              assertEqual(fetch.getCall(4).args, [
                "/admin/users/table?offset=10&limit=10",
                { method: "GET" },
              ]);
            });

            it("performs expected second request", async function () {
              assertEqual(fetch.getCall(4).args, [
                "/admin/users/table?offset=10&limit=10",
                { method: "GET" },
              ]);

              nextPageButton.click();

              const args = await awaitResult(() => {
                return fetch.getCall(5)?.args || null;
              });

              assertEqual(args, [
                "/admin/users/table?offset=20&limit=10",
                { method: "GET" },
              ]);
            });

            it("displays updated tab heading interval", async function () {
              const headingEl = document.querySelector(
                "form[name='created_users'] > h5",
              );
              // normalize whitespace caused by nested elements
              const headingText = headingEl.textContent
                .split(" ")
                .map((s) => s.trim())
                .filter((s) => s)
                .join(" ");

              const expected =
                "Created user accounts (11 to 20 of 30 found, and 30 total)";
              // we don't want to assert the tooltip, so we slice to the
              // expected prefix
              const actual = headingText.slice(0, expected.length);
              assertEqual(actual, expected);
            });
          });

          describe("when going to previous page", () => {
            let prevPageButton;

            beforeEach(async function () {
              fetch
                .onCall(4)
                .returns(
                  resolve(fetchHTML(FETCH_USERS_TABLE_LIMIT_10_OFFSET_20_HTML)),
                );

              fetch
                .onCall(5)
                .returns(
                  resolve(fetchHTML(FETCH_USERS_TABLE_LIMIT_10_OFFSET_10_HTML)),
                );

              // find and click last page button
              const lastPageLis = paginationNav.querySelectorAll(
                "li.page-item:not(.page-prev,.page-next)",
              );
              const lastPageButton =
                lastPageLis[lastPageLis.length - 1].querySelector("button");
              lastPageButton.click();

              // await expected last page row being visible
              await awaitQuerySelectorTextContent(
                "table#created_users_table > tbody > tr > td",
                "Ursula Underwood",
              );

              // find and click prev page button
              const prevPageLi = paginationNav.querySelector(
                "li.page-item.page-prev",
              );
              prevPageButton = prevPageLi.querySelector("button");
              prevPageButton.click();

              // await expected row being visible
              await awaitQuerySelectorTextContent(
                "table#created_users_table > tbody > tr > td",
                "Kevin King",
              );
            });

            it("performs expected request", async function () {
              assertEqual(fetch.getCall(5).args, [
                "/admin/users/table?offset=10&limit=10",
                { method: "GET" },
              ]);
            });

            it("performs expected second request", async function () {
              fetch
                .onCall(6)
                .returns(
                  resolve(fetchHTML(FETCH_USERS_TABLE_LIMIT_10_OFFSET_0_HTML)),
                );

              assertEqual(fetch.getCall(5).args, [
                "/admin/users/table?offset=10&limit=10",
                { method: "GET" },
              ]);

              prevPageButton.click();

              const args = await awaitResult(() => {
                return fetch.getCall(6)?.args || null;
              });

              assertEqual(args, [
                "/admin/users/table?offset=0&limit=10",
                { method: "GET" },
              ]);
            });

            it("sets expected active page", async function () {
              const pageLinksActive = Array.from(
                paginationNav.querySelectorAll(
                  "li.page-item > button.page-link",
                ),
              ).map((pageLink) => pageLink.classList.contains("active"));

              assertEqual(pageLinksActive, [false, false, true, false, false]);
            });
          });

          describe("when changing users per page", () => {
            async function changePagesLimit(
              limit = 25,
              html = FETCH_USERS_TABLE_LIMIT_25_OFFSET_0_HTML,
              callIdx = 4,
            ) {
              const limitSelect = document.querySelector(
                "select[name='limit']",
              );

              fetch.onCall(callIdx).returns(resolve(fetchHTML(html)));

              limitSelect.value = `${limit}`;
              limitSelect.dispatchEvent(new window.InputEvent("input"));

              await awaitResult(() => {
                return fetch.getCall(callIdx)?.args || null;
              });
            }

            it("performs expected request", async function () {
              await changePagesLimit();

              const args = fetch.getCall(4).args;

              assertEqual(args, [
                "/admin/users/table?offset=0&limit=25",
                { method: "GET" },
              ]);
            });

            it("displays updated tab heading interval", async function () {
              await changePagesLimit();

              const headingEl = document.querySelector(
                "form[name='created_users'] > h5",
              );
              // normalize whitespace caused by nested elements
              const headingText = headingEl.textContent
                .split(" ")
                .map((s) => s.trim())
                .filter((s) => s)
                .join(" ");

              const expected =
                "Created user accounts (1 to 25 of 30 found, and 30 total)";
              // we don't want to assert the tooltip, so we slice to the
              // expected prefix
              const actual = headingText.slice(0, expected.length);
              assertEqual(actual, expected);
            });

            it("displays tab heading interval capped at total", async function () {
              await changePagesLimit();
              fetch
                .onCall(5)
                .returns(
                  resolve(fetchHTML(FETCH_USERS_TABLE_LIMIT_25_OFFSET_25_HTML)),
                );
              const nextPageLi = paginationNav.querySelector(
                "li.page-item.page-next",
              );
              const nextPageButton = nextPageLi.querySelector("button");
              nextPageButton.click();
              // await expected row being visible
              await awaitQuerySelectorTextContent(
                "table#created_users_table > tbody > tr > td",
                "Zacharias Ziegler",
              );

              const headingEl = document.querySelector(
                "form[name='created_users'] > h5",
              );
              // normalize whitespace caused by nested elements
              const headingText = headingEl.textContent
                .split(" ")
                .map((s) => s.trim())
                .filter((s) => s)
                .join(" ");

              const expected =
                "Created user accounts (26 to 30 of 30 found, and 30 total)";
              // we don't want to assert the tooltip, so we slice to the
              // expected prefix
              const actual = headingText.slice(0, expected.length);
              assertEqual(actual, expected);
            });

            it("contains expected page items", async function () {
              await changePagesLimit();

              const pageLinks = paginationNav.querySelectorAll(
                "li.page-item > button.page-link",
              );

              assertEqual(pageLinks.length, 4);
              for (let [idx, expected] of [
                [0, "«"],
                [1, "1"],
                [2, "2"],
                [3, "»"],
              ]) {
                assertEqual(pageLinks[idx].innerHTML.trim(), expected);
              }
            });

            it("sets expected active page", async function () {
              await changePagesLimit();

              const pageLinksActive = Array.from(
                paginationNav.querySelectorAll(
                  "li.page-item > button.page-link",
                ),
              ).map((pageLink) => pageLink.classList.contains("active"));

              assertEqual(pageLinksActive, [false, true, false, false]);
            });

            it("resets offset to proper increment", async function () {
              // first go to next page, to get an offset that is not in
              // alignment, with the later selected limit
              fetch
                .onCall(4)
                .returns(
                  resolve(fetchHTML(FETCH_USERS_TABLE_LIMIT_10_OFFSET_10_HTML)),
                );

              // find and click next page button
              const nextPageLi = paginationNav.querySelector(
                "li.page-item.page-next",
              );
              const nextPageButton = nextPageLi.querySelector("button");
              nextPageButton.click();

              // await expected row being visible
              await awaitQuerySelectorTextContent(
                "table#created_users_table > tbody > tr > td",
                "Kevin King",
              );

              await changePagesLimit(
                25,
                FETCH_USERS_TABLE_LIMIT_25_OFFSET_0_HTML,
                5,
              );

              assertEqual(fetch.getCall(5).args, [
                "/admin/users/table?offset=0&limit=25",
                { method: "GET" },
              ]);
            });
          });
        });

        describe("when resetting two-factor key", () => {
          let twoFactorResetButton;

          beforeEach(async function () {
            const firstRow = await awaitQuerySelector(
              "table#created_users_table > tbody > tr",
            );
            twoFactorResetButton = firstRow.querySelector(
              "ul.row-menu > li > button[data-bind-onclick='userResetTwoFactorKey']",
            );
          });

          it("sends request", async function () {
            fetch.onCall(4).returns(resolve(fetchJSON({})));

            twoFactorResetButton.click();

            const reset_twofactor_keyFetchCall = await awaitResult(
              () => fetch.getCall(4) || null,
            );
            assertEqual(reset_twofactor_keyFetchCall.args, [
              "/admin/users/reset_twofactor_key",
              {
                method: "POST",
                body: JSON.stringify({
                  user_dn:
                    "/C=DK/ST=NA/L=NA/O=Aarhus Universitet/OU=NA/CN=Anders " +
                    "Andersen/emailAddress=aa@au.dk",
                }),
                headers: { "Content-Type": "application/json" },
              },
            ]);
          });

          it("displays popup with result", async function () {
            fetch.onCall(4).returns(resolve(fetchJSON({})));

            twoFactorResetButton.click();

            const popupTitle = await awaitQuerySelectorTextContent(
              "#admin-modal-popup [data-bind-observe='title']",
            );
            const popupMessage = await awaitQuerySelectorTextContent(
              "#admin-modal-popup [data-bind-observe='message']",
            );

            assertEqual(
              popupTitle,
              "Successfully reset two-factor authentication key",
            );
            assertEqual(
              popupMessage,
              "The two-factor authentication key for Anders Andersen has been reset.",
            );
          });

          it("can close result popup", async function () {
            fetch.onCall(4).returns(resolve(fetchJSON({})));

            twoFactorResetButton.click();

            const popupCloseButtonTextContent =
              await awaitQuerySelectorTextContent("#admin-modal-popup button");
            const popupCloseButton = document.querySelector(
              "#admin-modal-popup button",
            );
            popupCloseButton.click();

            assertEqual(popupCloseButtonTextContent.trim(), "Close");
            // await popup invisible
            await awaitResult(() => {
              const popupContainer = document.querySelector(
                "#admin-modal-popup .migux-popup-container",
              );
              return popupContainer.style.display == "none" ? true : null;
            });
          });

          it("displays errors", async function () {
            fetch
              .onCall(4)
              .returns(resolve(fetchError("error fetching user popup")));

            twoFactorResetButton.click();
            const errorMessage = await awaitQuerySelectorTextContent(
              "form[name='created_users'] .tab-actions__error",
            );

            assertEqual(errorMessage, "error fetching user popup");
          });
        });
      });

      describe("when listing requested account requests", () => {
        it("has active tab", () => {
          const tab = document.querySelector(
            "ul.Tabs > li.TabsItem:nth-child(2)",
          );
          assertEqual(tab.textContent, "Requested");
          assertTrue(tab.classList.contains("TabsItem--active"));
        });

        it("searches requested account requests", () => {
          assertEqual(fetch.getCall(3).args, [
            "/admin/accountreqs/table?query=&state=requested",
            { method: "GET" },
          ]);
        });

        it("loads the rows", async function () {
          const rows = await awaitQuerySelectorAll(
            "table#account_requests_table > tbody > tr",
          );
          assertEqual(rows.length, 3);
          const fullName = rows[0].querySelector(
            "td:nth-child(2) > div:nth-child(1)",
          ).textContent;
          assertEqual(fullName, "Alice Andersen");
        });

        it("displays tab heading interval", async function () {
          const headingEl = document.querySelector(
            "form[name='account_requests'] > h5",
          );
          // normalize whitespace caused by nested elements
          const headingText = visibleTextContent(headingEl)
            .split(" ")
            .map((s) => s.trim())
            .filter((s) => s)
            .join(" ");

          const expected = "Requested account requests (3 of 3, of 10 total)";
          // we don't want to assert the tooltip, so we slice to the
          // expected prefix
          const actual = headingText.slice(0, expected.length);
          assertEqual(actual, expected);
        });

        describe("tooltips", () => {
          it("are initially not visible", () => {
            const tooltipButton = document.querySelector(".tooltip-button");
            const tooltip = tooltipButton.querySelector(".MiguxTooltip");
            assertEqual(tooltip.style.display, "none");
          });

          it("tooltips become visible when focused", () => {
            const tooltipButton = document.querySelector(".tooltip-button");
            const tooltip = tooltipButton.querySelector(".MiguxTooltip");
            tooltipButton.focus();
            assertNotEqual(tooltip.style.display, "none");
          });

          it("tooltips become invisible when unfocused", () => {
            const tooltipButton = document.querySelector(".tooltip-button");
            const tooltip = tooltipButton.querySelector(".MiguxTooltip");
            tooltipButton.focus();
            assertNotEqual(tooltip.style.display, "none");
            tooltipButton.blur();
            assertEqual(tooltip.style.display, "none");
          });
        });

        it("has visible reject button", async function () {
          const rejectButton = await awaitQuerySelector(
            ".tab-actions button[data-bind-onclick='rejectRequest']",
          );
          assertEqual(rejectButton.style.display, "");
        });

        it("has invisible create user button", async function () {
          const rejectButton = await awaitQuerySelector(
            ".tab-actions button[data-bind-onclick='createUserRequest']",
          );
          assertEqual(rejectButton.style.display, "none");
        });

        it("has visible forward button", async function () {
          const rejectButton = await awaitQuerySelector(
            ".tab-actions button[data-bind-onclick='forwardRequest']",
          );
          assertEqual(rejectButton.style.display, "");
        });

        it("displays placeholder if no results are found", async function () {
          // due to the test setup the easiest way to test this is to re-trigger
          // the tab reload, by changing to the pending tab and then back
          fetch
            .onCall(4)
            .returns(resolve(fetchHTML(FETCH_ACCREQS_PENDING_HTML)));
          fetch.onCall(5).returns(resolve(fetchHTML(FETCH_TABLE_EMPTY_HTML)));
          const requestedTab = document.querySelector(
            "ul.Tabs > li.TabsItem:nth-child(2)",
          );
          assertEqual(requestedTab.textContent, "Requested");
          const pendingTab = document.querySelector(
            "ul.Tabs > li.TabsItem:nth-child(3)",
          );
          assertEqual(pendingTab.textContent, "Pending");

          pendingTab.click();
          await awaitQuerySelector("table#account_requests_table > tbody > tr");

          requestedTab.click();
          const placeholder = await awaitQuerySelectorTextContent(
            "form[name='account_requests'] [data-bind-observe-html='results_placeholder']",
          );

          assertEqual(placeholder, "Found no account requests.");
        });

        it("can forward selected account request", async function () {
          fetch.onCall(4).returns(
            resolve({
              ok: true,
              json: async () => ({
                status: 200,
                error: null,
                data: { errors: {}, successes: ["tmp11111111"] },
              }),
            }),
          );
          fetch
            .onCall(5)
            .returns(resolve(fetchJSON(FETCH_ACCREQ_SUMMARY_RESULT)));
          fetch
            .onCall(6)
            .returns(resolve(fetchJSON(FETCH_ACCREQS_ACCEPTED_HTML)));

          // find select checkbox element
          const idSelEl = await awaitQuerySelector(
            "[name='accreq_id'][value='tmp11111111']",
          );
          const selCell = idSelEl.parentElement;
          const selEl = selCell.querySelector("input[type='checkbox']");

          // select account request
          selEl.click();

          // find and click forward button
          const forwardEl = document.querySelector(
            "button[data-bind-onclick='forwardRequest']",
          );
          forwardEl.click();

          // assert that expected forward request was sent
          const forwardFetchCall = fetch.getCall(4);
          assertEqual(forwardFetchCall.args, [
            "/admin/accountreqs/forward",
            {
              method: "POST",
              body: JSON.stringify({ accreq_ids: ["tmp11111111"] }),
              headers: { "Content-Type": "application/json" },
            },
          ]);
        });

        it("displays error if forwarding without selecting", async function () {
          // find and click forward button
          const forwardEl = document.querySelector(
            "button[data-bind-onclick='forwardRequest']",
          );
          forwardEl.click();

          const errorMessage = await awaitQuerySelectorTextContent(
            "form[name='account_requests'] .tab-actions__error",
          );

          assertEqual(
            errorMessage,
            "You must select at least one account request to forward.",
          );
          // assert that no forward request was sent
          assertEqual(fetch.callCount, 4);
        });

        it("displays forward fetch error", async function () {
          fetch
            .onCall(4)
            .returns(
              resolve(fetchError("error occurred forwarding account request")),
            );

          // find select checkbox element
          const idSelEl = await awaitQuerySelector(
            "[name='accreq_id'][value='tmp11111111']",
          );
          const selCell = idSelEl.parentElement;
          const selEl = selCell.querySelector("input[type='checkbox']");

          // select account request
          selEl.click();

          // find and click forward button
          const forwardEl = document.querySelector(
            "button[data-bind-onclick='forwardRequest']",
          );
          forwardEl.click();

          const errorMessage = await awaitQuerySelectorTextContent(
            "form[name='account_requests'] .tab-actions__error",
          );
          assertEqual(
            errorMessage,
            "error occurred forwarding account request",
          );
        });

        it("can reject selected account request", async function () {
          fetch.onCall(4).returns(
            resolve({
              ok: true,
              json: async () => ({
                status: 200,
                error: null,
                data: {
                  errors: {},
                  successes: ["tmp11111111"],
                },
              }),
            }),
          );
          fetch
            .onCall(5)
            .returns(resolve(fetchJSON(FETCH_ACCREQ_SUMMARY_RESULT)));
          fetch
            .onCall(6)
            .returns(resolve(fetchJSON(FETCH_ACCREQS_ACCEPTED_HTML)));

          // find select checkbox element
          const idSelEl = await awaitQuerySelector(
            "[name='accreq_id'][value='tmp11111111']",
            1000,
          );
          const selCell = idSelEl.parentElement;
          const selEl = selCell.querySelector("input[type='checkbox']");

          // select account request
          selEl.click();

          // find and click reject button
          const rejectEl = document.querySelector(
            "button[data-bind-onclick='rejectRequest']",
          );
          rejectEl.click();

          // insert a reject reason into the reject reason dialog, and accept
          const reasonDialog = await awaitQuerySelector("#rejectReasonDialog");
          const reasonTextarea = reasonDialog.querySelector("textarea");
          reasonTextarea.value = "reason to reject";
          reasonTextarea.dispatchEvent(new window.InputEvent("input"));
          const reasonSubmit = reasonDialog.querySelector(
            "button[type='submit']",
          );
          reasonSubmit.click();

          // assert that expected reject request was sent
          const rejectFetchCall = await awaitResult(
            () => fetch.getCall(4) || null,
          );
          assertEqual(rejectFetchCall.args, [
            "/admin/accountreqs/reject",
            {
              method: "POST",
              body: JSON.stringify({
                accreq_ids: ["tmp11111111"],
                reject_reason: "reason to reject",
              }),
              headers: { "Content-Type": "application/json" },
            },
          ]);
        });

        it("can cancel rejecting selected account request", async function () {
          // find select checkbox element
          const idSelEl = await awaitQuerySelector(
            "[name='accreq_id'][value='tmp11111111']",
            1000,
          );
          const selCell = idSelEl.parentElement;
          const selEl = selCell.querySelector("input[type='checkbox']");

          // select account request
          selEl.click();

          // find and click reject button
          const rejectEl = document.querySelector(
            "button[data-bind-onclick='rejectRequest']",
          );
          rejectEl.click();

          // cancel the reject reason dialog
          const reasonDialog = await awaitQuerySelector("#rejectReasonDialog");
          const reasonCancel = reasonDialog.querySelector(
            "button[type='button']",
          );
          reasonCancel.click();

          // wait for account request popup to be gone
          await awaitNotQuerySelector("#rejectReasonDialog");

          // assert that no forward request was sent
          assertEqual(fetch.callCount, 4);
        });

        it("displays error if rejecting without selecting", async function () {
          // find and click reject button
          const rejectEl = document.querySelector(
            "button[data-bind-onclick='rejectRequest']",
          );
          rejectEl.click();

          const errorMessage = await awaitQuerySelectorTextContent(
            "form[name='account_requests'] .tab-actions__error",
          );

          assertEqual(
            errorMessage,
            "You must select at least one account request to reject.",
          );
          // assert that no reject request was sent
          assertEqual(fetch.callCount, 4);
        });

        it("displays reject fetch error", async function () {
          fetch
            .onCall(4)
            .returns(
              resolve(fetchError("error occurred rejecting account request")),
            );

          // find select checkbox element
          const idSelEl = await awaitQuerySelector(
            "[name='accreq_id'][value='tmp11111111']",
          );
          const selCell = idSelEl.parentElement;
          const selEl = selCell.querySelector("input[type='checkbox']");

          // select account request
          selEl.click();

          // find and click reject button
          const rejectEl = document.querySelector(
            "button[data-bind-onclick='rejectRequest']",
          );
          rejectEl.click();

          // accept reason dialog
          const reasonSubmit = await awaitQuerySelector(
            "#rejectReasonDialog button[type='submit']",
          );
          reasonSubmit.click();

          const errorMessage = await awaitQuerySelectorTextContent(
            "form[name='account_requests'] .tab-actions__error",
          );
          assertEqual(errorMessage, "error occurred rejecting account request");
        });

        it("can view account request popup", async function () {
          fetch.onCall(4).returns(resolve(fetchHTML(FETCH_ACCREQ_POPUP_HTML)));

          const firstRow = await awaitQuerySelector(
            "table#account_requests_table > tbody > tr",
          );
          const popupButton = firstRow.querySelector(
            "ul.row-menu > li > button[data-bind-onclick='accountRequestPopup']",
          );
          popupButton.click();
          const popupItems = await awaitQuerySelectorAll(
            "form[name='account_request_popup'] > div > div .modal-body.view > dl > *",
          );

          // create an object with the popup labels as keys, and the popup
          // values as values
          const actual = {};
          for (let i = 0; i < popupItems.length - 1; i += 2) {
            actual[popupItems[i].textContent] =
              popupItems[i + 1].textContent.trim();
          }

          const expected = {
            "Account request ID": "tmp11111111",
            "Full name": "Alice Andersen",
            "E-mail": "alice.andersen@example.com",
            Organization: "University of Copenhagen",
            "Organizational unit": "Department of Computer Science",
            Country: "DK",
            State: "NA",
            Locality: "",
            "Peer's full name": "Carsten Christensen",
            "Peer's e-mail": "cc@ku.dk",
            "Expires at": "2024/09/27 13:00",
            "Distinguished name":
              "/C=DK/ST=NA/L=NA/O=University of Copenhagen/OU=Department of Computer Science" +
              "/CN=Alice Andersen/emailAddress=alice.andersen@example.com",
            "OpenID names": "",
            Comment:
              "an account request with the email alice.andersen@example.com",
          };
          assertEqual(popupButton.textContent, "View account request");
          assertEqual(
            JSON.stringify(actual, null, 2),
            JSON.stringify(expected, null, 2),
          );
          const expectedQueryParams = new URLSearchParams({
            accreq_id: "tmp11111111",
          });
          assertEqual(fetch.getCall(4).args, [
            `/admin/accountreqs/popup?${expectedQueryParams.toString()}`,
            { method: "GET" },
          ]);
        });

        it("can close account request popup", async function () {
          fetch.onCall(4).returns(resolve(fetchHTML(FETCH_ACCREQ_POPUP_HTML)));

          const firstRow = await awaitQuerySelector(
            "table#account_requests_table > tbody > tr",
          );
          const popupButton = firstRow.querySelector(
            "ul.row-menu > li > button[data-bind-onclick='accountRequestPopup']",
          );
          popupButton.click();
          const closeButton = await awaitQuerySelector(
            "form[name='account_request_popup'] > div > div > div .modal-footer" +
              " > button",
          );
          assertEqual(closeButton.textContent.trim(), "Close");
          closeButton.click();

          // wait for account request popup to be gone
          await awaitNotQuerySelector(
            "form[name='account_request_popup'] > div > div > *",
          );
          const popupContainer = document.querySelector(
            "form[name='account_request_popup'] > div > div",
          );

          assertEqual(popupContainer.childElementCount, 0);
          assertEqual(popupContainer.parentElement.style.display, "none");
        });

        it("displays account request popup error", async function () {
          fetch
            .onCall(4)
            .returns(
              resolve(fetchError("error fetching account request popup")),
            );

          const firstRow = await awaitQuerySelector(
            "table#account_requests_table > tbody > tr",
          );
          const popupButton = firstRow.querySelector(
            "ul.row-menu > li > button[data-bind-onclick='accountRequestPopup']",
          );
          popupButton.click();
          const errorMessage = await awaitQuerySelectorTextContent(
            "form[name='account_requests'] .tab-actions__error",
          );
          const popupContainer = document.querySelector(
            "form[name='account_request_popup'] > div > div",
          );

          assertEqual(errorMessage, "error fetching account request popup");
          assertEqual(popupContainer.childElementCount, 0);
        });

        describe("selecting checkboxes", () => {
          let selectAllCheckbox;
          let checkboxes = [];

          beforeEach(async function () {
            selectAllCheckbox = await awaitQuerySelector(
              "#account_requests_table th > input[type='checkbox']",
            );
            checkboxes = Array.from(
              await awaitQuerySelectorAll(
                "#account_requests_table td:nth-child(1) > input[type='checkbox']",
              ),
            );
          });

          it("checks all account request rows when checked", async function () {
            selectAllCheckbox.click();

            const actual = checkboxes.map((checkbox) => checkbox.checked);
            const expected = [true, true, true];

            assertEqual(actual, expected);
            assertTrue(selectAllCheckbox.checked);
          });

          it("unchecks all account requests when unchecked", async function () {
            selectAllCheckbox.click();
            assertTrue(selectAllCheckbox.checked);
            // uncheck
            selectAllCheckbox.click();

            const actual = checkboxes.map((checkbox) => checkbox.checked);
            const expected = [false, false, false];
            assertEqual(actual, expected);
            assertFalse(selectAllCheckbox.checked);
          });

          it("select all is unchecked when an account request row is unchecked", async function () {
            // check all
            selectAllCheckbox.click();
            assertEqual(
              checkboxes.map((checkbox) => checkbox.checked),
              [true, true, true],
            );

            // uncheck one
            checkboxes[1].click();

            const actual = checkboxes.map((checkbox) => checkbox.checked);
            const expected = [true, false, true];
            assertEqual(actual, expected);
            assertFalse(selectAllCheckbox.checked);
          });

          it("is checked when all account requests are checked", async function () {
            // is unchecked
            assertEqual(
              checkboxes.map((checkbox) => checkbox.checked),
              [false, false, false],
            );

            // check all one
            checkboxes.forEach((cb) => cb.click());

            assertTrue(selectAllCheckbox.checked);
          });

          it("can select all after select all has been unchecked indirectly", async function () {
            // check all
            selectAllCheckbox.click();
            assertEqual(
              checkboxes.map((checkbox) => checkbox.checked),
              [true, true, true],
            );
            // uncheck one
            checkboxes[1].click();
            assertEqual(
              checkboxes.map((checkbox) => checkbox.checked),
              [true, false, true],
            );
            assertFalse(selectAllCheckbox.checked);

            // re-check all
            selectAllCheckbox.click();

            const actual = checkboxes.map((checkbox) => checkbox.checked);
            const expected = [true, true, true];
            assertEqual(actual, expected);
            assertTrue(selectAllCheckbox.checked);
          });
        });
      });

      describe("when listing pending account requests", () => {
        beforeEach(() => {
          fetch
            .onCall(4)
            .returns(resolve(fetchHTML(FETCH_ACCREQS_PENDING_HTML)));

          const tab = document.querySelector(
            "ul.Tabs > li.TabsItem:nth-child(3)",
          );
          assertEqual(tab.textContent, "Pending");

          tab.click();
        });

        it("has active tab", () => {
          const tab = document.querySelector(
            "ul.Tabs > li.TabsItem:nth-child(3)",
          );
          assertEqual(tab.textContent, "Pending");
          assertTrue(tab.classList.contains("TabsItem--active"));
        });

        it("searches pending account requests", () => {
          assertEqual(fetch.lastCall.args, [
            "/admin/accountreqs/table?query=&state=pending",
            { method: "GET" },
          ]);
        });

        it("loads the rows", async function () {
          const rows = await awaitQuerySelectorAll(
            "table#account_requests_table > tbody > tr",
          );
          assertEqual(rows.length, 1);
          const fullName = rows[0].querySelector(
            "td:nth-child(2) > div:nth-child(1)",
          ).textContent;
          assertEqual(fullName, "Robert Rasmussen");
        });

        it("has visible reject button", async function () {
          const rejectButton = await awaitQuerySelector(
            ".tab-actions button[data-bind-onclick='rejectRequest']",
          );
          assertEqual(rejectButton.style.display, "");
        });

        it("has invisible create user button", async function () {
          const rejectButton = await awaitQuerySelector(
            ".tab-actions button[data-bind-onclick='createUserRequest']",
          );
          assertEqual(rejectButton.style.display, "none");
        });

        it("has invisible forward button", async function () {
          const rejectButton = await awaitQuerySelector(
            ".tab-actions button[data-bind-onclick='forwardRequest']",
          );
          assertEqual(rejectButton.style.display, "none");
        });

        it("can reject selected account request", async function () {
          fetch.onCall(5).returns(
            resolve({
              ok: true,
              json: async () => ({
                status: 200,
                error: null,
                data: {
                  errors: {},
                  successes: ["tmp22222222"],
                },
              }),
            }),
          );
          fetch
            .onCall(6)
            .returns(resolve(fetchJSON(FETCH_ACCREQ_SUMMARY_RESULT)));
          fetch
            .onCall(7)
            .returns(resolve(fetchJSON(FETCH_ACCREQS_ACCEPTED_HTML)));

          // find select checkbox element
          const idSelEl = await awaitQuerySelector(
            "[name='accreq_id'][value='tmp22222222']",
          );
          const selCell = idSelEl.parentElement;
          const selEl = selCell.querySelector("input[type='checkbox']");

          // select account request
          selEl.click();

          // find and click reject button
          const rejectEl = document.querySelector(
            "button[data-bind-onclick='rejectRequest']",
          );
          rejectEl.click();

          // insert a reject reason into the reject reason dialog, and accept
          const rejectDialog = await awaitQuerySelector("#rejectReasonDialog");
          const rejectReasonTextarea = rejectDialog.querySelector("textarea");
          rejectReasonTextarea.value = "reason to reject";
          rejectReasonTextarea.dispatchEvent(new window.InputEvent("input"));
          const rejectSubmit = rejectDialog.querySelector(
            "button[type='submit']",
          );
          rejectSubmit.click();

          // assert that expected reject request was sent
          const rejectFetchCall = await awaitResult(
            () => fetch.getCall(5) || null,
          );
          assertEqual(rejectFetchCall.args, [
            "/admin/accountreqs/reject",
            {
              method: "POST",
              body: JSON.stringify({
                accreq_ids: ["tmp22222222"],
                reject_reason: "reason to reject",
              }),
              headers: { "Content-Type": "application/json" },
            },
          ]);
        });
      });

      describe("when listing accepted account requests", () => {
        beforeEach(() => {
          fetch
            .onCall(4)
            .returns(resolve(fetchHTML(FETCH_ACCREQS_ACCEPTED_HTML)));

          const tab = document.querySelector(
            "ul.Tabs > li.TabsItem:nth-child(4)",
          );
          assertEqual(tab.textContent, "Accepted");
          tab.click();
        });

        it("has active tab", () => {
          const tab = document.querySelector(
            "ul.Tabs > li.TabsItem:nth-child(4)",
          );
          assertEqual(tab.textContent, "Accepted");
          assertTrue(tab.classList.contains("TabsItem--active"));
        });

        it("searches accepted account requests", () => {
          assertEqual(fetch.lastCall.args, [
            "/admin/accountreqs/table?query=&state=accepted",
            { method: "GET" },
          ]);
        });

        it("loads the rows", async function () {
          const rows = await awaitQuerySelectorAll(
            "table#account_requests_table > tbody > tr",
          );
          assertEqual(rows.length, 3);
          const fullName = rows[0].querySelector(
            "td:nth-child(2) > div:nth-child(1)",
          ).textContent;
          assertEqual(fullName, "Emily Evans");
        });

        it("has visible reject button", async function () {
          const rejectButton = await awaitQuerySelector(
            ".tab-actions button[data-bind-onclick='rejectRequest']",
          );
          assertEqual(rejectButton.style.display, "");
        });

        it("has visible create user button", async function () {
          const rejectButton = await awaitQuerySelector(
            ".tab-actions button[data-bind-onclick='createUserRequest']",
          );
          assertEqual(rejectButton.style.display, "");
        });

        it("has invisible forward button", async function () {
          const rejectButton = await awaitQuerySelector(
            ".tab-actions button[data-bind-onclick='forwardRequest']",
          );
          assertEqual(rejectButton.style.display, "none");
        });

        it("can reject selected account request", async function () {
          fetch.onCall(5).returns(
            resolve({
              ok: true,
              json: async () => ({
                status: 200,
                error: null,
                data: {
                  errors: {},
                  successes: ["tmp33333333"],
                },
              }),
            }),
          );
          fetch
            .onCall(6)
            .returns(resolve(fetchJSON(FETCH_ACCREQ_SUMMARY_RESULT)));
          fetch
            .onCall(7)
            .returns(resolve(fetchJSON(FETCH_ACCREQS_ACCEPTED_HTML)));

          // find select checkbox element
          const idSelEl = await awaitQuerySelector(
            "[name='accreq_id'][value='tmp33333333']",
          );
          const selCell = idSelEl.parentElement;
          const selEl = selCell.querySelector("input[type='checkbox']");

          // select account request
          selEl.click();

          // find and click reject button
          const rejectEl = document.querySelector(
            "button[data-bind-onclick='rejectRequest']",
          );
          rejectEl.click();

          // insert a reject reason into the reject reason dialog, and accept
          const reasonDialog = await awaitQuerySelector("#rejectReasonDialog");
          const reasonTextarea = reasonDialog.querySelector("textarea");
          reasonTextarea.value = "reason to reject";
          reasonTextarea.dispatchEvent(new window.InputEvent("input"));
          const reasonSubmit = reasonDialog.querySelector(
            "button[type='submit']",
          );
          reasonSubmit.click();

          // assert that expected reject request was sent
          const rejectFetchCall = await awaitResult(
            () => fetch.getCall(5) || null,
          );
          assertEqual(rejectFetchCall.args, [
            "/admin/accountreqs/reject",
            {
              method: "POST",
              body: JSON.stringify({
                accreq_ids: ["tmp33333333"],
                reject_reason: "reason to reject",
              }),
              headers: { "Content-Type": "application/json" },
            },
          ]);
        });

        it("can create user for selected account request", async function () {
          fetch.onCall(5).returns(
            resolve({
              ok: true,
              json: async () => ({
                status: 200,
                error: null,
                data: {
                  errors: {},
                  successes: ["tmp33333333"],
                },
              }),
            }),
          );
          fetch
            .onCall(6)
            .returns(resolve(fetchJSON(FETCH_ACCREQ_SUMMARY_RESULT)));
          fetch
            .onCall(7)
            .returns(resolve(fetchJSON(FETCH_ACCREQS_ACCEPTED_HTML)));

          // find select checkbox element
          const idSelEl = await awaitQuerySelector(
            "[name='accreq_id'][value='tmp33333333']",
          );
          const selCell = idSelEl.parentElement;
          const selEl = selCell.querySelector("input[type='checkbox']");

          // select account request
          selEl.click();

          // find and click create user button
          const createUserEl = document.querySelector(
            "button[data-bind-onclick='createUserRequest']",
          );
          createUserEl.click();

          // assert that expected create user request was sent
          const createUserFetchCall = fetch.getCall(5);
          assertEqual(createUserFetchCall.args, [
            "/admin/users/create",
            {
              method: "POST",
              body: JSON.stringify({ accreq_ids: ["tmp33333333"] }),
              headers: { "Content-Type": "application/json" },
            },
          ]);
        });

        it("displays error if create user fetch errors", async function () {
          fetch
            .onCall(5)
            .returns(resolve(fetchError("error occurred creating user")));

          // find select checkbox element
          const idSelEl = await awaitQuerySelector(
            "[name='accreq_id'][value='tmp33333333']",
          );
          const selCell = idSelEl.parentElement;
          const selEl = selCell.querySelector("input[type='checkbox']");

          // select account request
          selEl.click();

          // find and click create user button
          const createUserEl = document.querySelector(
            "button[data-bind-onclick='createUserRequest']",
          );
          createUserEl.click();

          const errorMessage = await awaitQuerySelectorTextContent(
            "form[name='account_requests'] .tab-actions__error",
          );
          assertEqual(errorMessage, "error occurred creating user");
        });

        it("displays error if creating user without selecting", async function () {
          // find and click create user button
          const createUserEl = document.querySelector(
            "button[data-bind-onclick='createUserRequest']",
          );
          createUserEl.click();

          const errorMessage = await awaitQuerySelectorTextContent(
            "form[name='account_requests'] .tab-actions__error",
          );

          assertEqual(
            errorMessage,
            "You must select at least one account request to create user for.",
          );
          // assert that no create user request was sent
          assertEqual(fetch.callCount, 5);
        });
      });

      describe("when listing accepted invalid_peer_contact requests", () => {
        beforeEach(() => {
          fetch.onCall(4).returns(
            resolve({
              ok: true,
              text: async () => FETCH_ACCREQS_INVALID_PEER_CONTACT_HTML,
            }),
          );

          const tab = document.querySelector(
            "ul.Tabs > li.TabsItem:nth-child(5)",
          );
          assertEqual(tab.textContent, "Invalid peer contact");
          tab.click();
        });

        it("has active tab", () => {
          const tab = document.querySelector(
            "ul.Tabs > li.TabsItem:nth-child(5)",
          );
          assertEqual(tab.textContent, "Invalid peer contact");
          assertTrue(tab.classList.contains("TabsItem--active"));
        });

        it("searches invalid_peer_contact account requests", () => {
          assertEqual(fetch.lastCall.args, [
            "/admin/accountreqs/table?query=&state=invalid_peer_contact",
            { method: "GET" },
          ]);
        });

        it("loads the rows", async function () {
          const rows = await awaitQuerySelectorAll(
            "table#account_requests_table > tbody > tr",
          );
          assertEqual(rows.length, 1);
          const fullName = rows[0].querySelector(
            "td:nth-child(2) > div:nth-child(1)",
          ).textContent;
          assertEqual(fullName, "Michael Mitchell");
        });

        it("has visible reject button", async function () {
          const rejectButton = await awaitQuerySelector(
            ".tab-actions button[data-bind-onclick='rejectRequest']",
          );
          assertEqual(rejectButton.style.display, "");
        });

        it("has invisible create user button", async function () {
          const rejectButton = await awaitQuerySelector(
            ".tab-actions button[data-bind-onclick='createUserRequest']",
          );
          assertEqual(rejectButton.style.display, "none");
        });

        it("has invisible forward button", async function () {
          const rejectButton = await awaitQuerySelector(
            ".tab-actions button[data-bind-onclick='forwardRequest']",
          );
          assertEqual(rejectButton.style.display, "none");
        });

        it("can reject selected account request", async function () {
          fetch.onCall(5).returns(
            resolve({
              ok: true,
              json: async () => ({
                status: 200,
                error: null,
                data: {
                  errors: {},
                  successes: ["tmp44444444"],
                },
              }),
            }),
          );
          fetch
            .onCall(6)
            .returns(resolve(fetchJSON(FETCH_ACCREQ_SUMMARY_RESULT)));
          fetch
            .onCall(7)
            .returns(resolve(fetchJSON(FETCH_ACCREQS_ACCEPTED_HTML)));

          // find select checkbox element
          const idSelEl = await awaitQuerySelector(
            "[name='accreq_id'][value='tmp44444444']",
            1000,
          );
          const selCell = idSelEl.parentElement;
          const selEl = selCell.querySelector("input[type='checkbox']");

          // select account request
          selEl.click();

          // find and click reject button
          const rejectEl = document.querySelector(
            "button[data-bind-onclick='rejectRequest']",
          );
          rejectEl.click();

          // insert a reject reason into the reject reason dialog, and accept
          const reasonDialog = await awaitQuerySelector("#rejectReasonDialog");
          const reasonTextarea = reasonDialog.querySelector("textarea");
          reasonTextarea.value = "reason to reject";
          reasonTextarea.dispatchEvent(new window.InputEvent("input"));
          const reasonSubmit = reasonDialog.querySelector(
            "button[type='submit']",
          );
          reasonSubmit.click();

          // assert that expected reject request was sent
          const rejectFetchCall = await awaitResult(
            () => fetch.getCall(5) || null,
          );
          assertEqual(rejectFetchCall.args, [
            "/admin/accountreqs/reject",
            {
              method: "POST",
              body: JSON.stringify({
                accreq_ids: ["tmp44444444"],
                reject_reason: "reason to reject",
              }),
              headers: { "Content-Type": "application/json" },
            },
          ]);
        });
      });
    });
  });
});
