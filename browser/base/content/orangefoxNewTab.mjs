/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/* global RPMSendQuery */

const $ = id => document.getElementById(id);
const query = (action, data) => RPMSendQuery(`OrangeFoxNewTab:${action}`, data);

function render(state) {
  document.body.dataset.background = state.background;
  document.l10n.setAttributes($("search"), "orangefox-newtab-search-engine", {
    engine: state.engine,
  });
  const fragment = document.createDocumentFragment();
  for (const shortcut of state.shortcuts) {
    const item = document.createElement("li");
    const link = document.createElement("a");
    link.className = "shortcut";
    link.href = shortcut.url;
    link.title = shortcut.url;
    const icon = document.createElement("span");
    icon.className = "shortcut-icon";
    icon.setAttribute("aria-hidden", "true");
    icon.textContent = shortcut.hostname.replace(/^www\./, "")[0].toUpperCase();
    const title = document.createElement("span");
    title.className = "shortcut-title";
    title.textContent = shortcut.title;
    link.append(icon, title);
    item.append(link);
    fragment.append(item);
  }
  $("shortcuts").replaceChildren(fragment);
  document.querySelector(
    `input[name="background"][value="${state.background}"]`
  ).checked = true;
}

function showError() {
  $("status").hidden = false;
  document.l10n.setAttributes($("status"), "orangefox-newtab-error");
}

$("search-form").addEventListener("submit", async event => {
  event.preventDefault();
  const terms = $("search").value.trim();
  if (terms) {
    try {
      await query("Search", terms);
    } catch {
      showError();
    }
  }
});

$("background-settings").addEventListener("click", () =>
  $("background-dialog").showModal()
);
$("background-dialog").addEventListener("change", async event => {
  if (event.target.name === "background") {
    try {
      render(await query("SetBackground", event.target.value));
    } catch {
      showError();
    }
  }
});
$("add-shortcut").addEventListener("click", () => {
  $("shortcut-form").reset();
  $("shortcut-error").hidden = true;
  $("shortcut-dialog").showModal();
});
$("shortcut-cancel").addEventListener("click", () =>
  $("shortcut-dialog").close()
);
$("shortcut-form").addEventListener("submit", async event => {
  event.preventDefault();
  try {
    render(
      await query("AddShortcut", {
        title: $("shortcut-name").value,
        url: $("shortcut-url").value,
      })
    );
    $("shortcut-dialog").close();
  } catch {
    $("shortcut-error").hidden = false;
  }
});

document.addEventListener("visibilitychange", () => {
  if (!document.hidden) {
    query("GetState").then(render, showError);
  }
});

query("GetState").then(render, showError);
