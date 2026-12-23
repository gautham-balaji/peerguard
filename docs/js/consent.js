// The card a visitor sees before PeerGuard contacts anyone. The form and the assistant both
// open this one card, and nothing is sent unless the visitor presses the first button.

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

/** One row of the list: who it is, the exact host, and anything the visitor should know. */
function row(name, host, note) {
  const item = element("li");
  if (name) item.append(element("strong", name));
  item.append(element("span", host, "address"));
  if (note) item.append(element("span", note, "quiet"));
  return item;
}

/**
 * Ask the visitor before contacting the sites in a plan.
 *
 * @param {object} plan What Desk.plan() returned with ok true.
 * @returns {Promise<boolean>} True only when the visitor pressed the button that agrees.
 */
export function askConsent(plan) {
  return new Promise((resolve) => {
    const total = plan.checkers.length + 1;
    const dialog = element("dialog", "", "consent");
    dialog.setAttribute("aria-labelledby", "consent-title");
    const title = element("h2", `Contact these ${total} sites?`);
    title.id = "consent-title";
    // Start on the heading, which Enter cannot press, so a stray Enter agrees to nothing.
    title.tabIndex = -1;
    title.autofocus = true;
    const target = element("ul");
    target.append(row("", plan.host, "Your browser reads its public agent files."));
    const checkers = element("ul");
    for (const checker of plan.checkers) {
      checkers.append(row(checker.name, new URL(checker.home).host, checker.disclose));
    }
    const sent = element("p", "Each checker gets this address, or the network address we find there, and reads the site itself:");
    const address = element("p", plan.address, "address sent");
    const note = element("p", "Like any site you visit, they also see your IP address. Nothing you type in the chat is sent to them.", "quiet");
    const agree = element("button", `Contact ${total} sites`, "primary");
    const decline = element("button", "Don't contact anyone", "secondary");
    agree.type = "button";
    decline.type = "button";
    agree.addEventListener("click", () => dialog.close("agree"));
    decline.addEventListener("click", () => dialog.close("decline"));
    // Escape closes the dialog too, without "agree".
    dialog.addEventListener("close", () => {
      dialog.remove();
      resolve(dialog.returnValue === "agree");
    });
    const buttons = element("div", "", "buttons");
    buttons.append(agree, decline);
    dialog.append(title, element("h3", "The site you are checking"), target, element("h3", "The checkers"), checkers, sent, address, note, buttons);
    document.body.append(dialog);
    dialog.showModal();
  });
}
