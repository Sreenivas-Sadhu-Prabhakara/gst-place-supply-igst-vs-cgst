/* GST place of supply — the browser interface. All rules live in POS (assets/pos.js);
   this file moves answers between the form and the page, and keeps saved notes in
   localStorage on this device. No network calls. */
(function () {
  "use strict";
  var P = window.POS;
  var KEY = "omsme-gst-place-of-supply-notes-v1";
  function $(id) { return document.getElementById(id); }
  function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }
  function show(id, on) { $(id).hidden = !on; }

  var SEGS = {}; // key -> chosen value of a segmented button group
  var SELECTS = ["goodsTrade", "goodsMode", "goodsState", "billToState", "service", "telecomType", "placeState", "destState", "supplierState", "recipientState"];
  var TEXTS = ["date", "supplierGstin", "recipientGstin"];
  var CHECKS = ["multi", "alsoOutside", "remote", "tempImport", "future", "courier", "destOut", "epay", "bankAccount", "supplierSez", "recipientSez"];

  // ---- build the option lists ----
  document.querySelectorAll("select[data-states]").forEach(function (s) {
    s.appendChild(new Option("— choose —", ""));
    if (s.hasAttribute("data-out")) s.appendChild(new Option("Outside India", P.OUT));
    P.STATES.forEach(function (st) { s.appendChild(new Option(st[1] + " (" + st[0] + ")", st[0])); });
  });
  P.SERVICES.forEach(function (s) { $("service").appendChild(new Option(s.label, s.key)); });
  Object.keys(P.TELECOM).forEach(function (k) { $("telecomType").appendChild(new Option(P.TELECOM[k], k)); });

  // "No address on record" is its own choice, so leaving the list untouched is never read as an answer.
  function setRecipientStateOptions(withNone) {
    var s = $("recipientState"), none = s.querySelector('option[value="' + P.NO_ADDRESS + '"]');
    if (withNone && !none) s.insertBefore(new Option("No address on record", P.NO_ADDRESS), s.options[1]);
    if (!withNone && none) none.remove();
  }

  // ---- read the form ----
  function read() {
    var i = {};
    Object.keys(SEGS).forEach(function (k) { i[k] = SEGS[k]; });
    SELECTS.concat(TEXTS).forEach(function (k) { i[k] = $(k).value; });
    CHECKS.forEach(function (k) { i[k] = $(k).checked; });
    return i;
  }

  // Questions that depend on an earlier answer are cleared when that answer changes,
  // so a value typed for one kind of supply never carries into another.
  function clear(ids) {
    ids.forEach(function (k) {
      var n = $(k);
      if (n.type === "checkbox") n.checked = false; else n.value = "";
    });
  }
  var SERVICE_DEPENDENT = ["telecomType", "placeState", "destState"].concat(CHECKS.filter(function (k) { return !/Sez$/.test(k); }));

  // ---- show only the questions this supply asks ----
  function layout() {
    var i = read(), goods = i.kind === "goods", services = i.kind === "services";
    show("goods-block", goods);
    show("service-block", services);
    var importing = goods && i.goodsTrade === "import";
    show("supplier-block", !importing);
    $("supplier-h").textContent = importing ? "2 · You, the supplier — not asked for imports (the importer’s location decides)" : "2 · You, the supplier";
    show("supplierState-f", !importing && i.supplierIn === "IN");
    show("supplierSez-f", !importing && i.supplierIn === "IN");

    show("goodsMode-f", goods && i.goodsTrade === "domestic");
    var m = goods && i.goodsTrade === "domestic" ? i.goodsMode : "";
    show("billToState-f", m === "billto");
    show("goodsState-f", !!m);
    $("goodsState-l").textContent = {
      movement: "Where the movement of the goods ends for delivery", billto: "Where the goods are delivered (for the record)",
      nomove: "Where the goods are when handed over", installed: "Where the goods are assembled or installed",
      onboard: "Where the goods are taken on board"
    }[m] || "Where the goods are delivered";

    $("unknown-btn").hidden = !services;
    if (!services && SEGS.recipientIn === "UNKNOWN") setSeg("recipientIn", "");
    show("recipientRegistered-f", SEGS.recipientIn === "IN");
    var reg = SEGS.recipientIn === "IN" ? SEGS.recipientRegistered : "";
    show("recipientState-f", !!reg);
    show("recipientGstin-f", reg === "yes");
    show("recipientSez-f", reg === "yes");
    setRecipientStateOptions(reg === "no");
    $("recipientState-l").textContent = reg === "yes" ? (importing ? "State of the importer’s GSTIN" : "State of the recipient’s GSTIN that receives this supply")
      : "State of the recipient’s address on your records";
    $("recipientState-h").textContent = reg === "yes" ? "Its registered place of business, not its head office in another State."
      : goods ? "For goods: the address recorded on the invoice. If the invoice shows a billing and a delivery address, use the delivery address (CBIC Circular 209/3/2024-GST). Choose “No address on record” only if the invoice records none."
        : "Choose “No address on record” if you hold none.";

    var cat = services ? P.SERVICES.filter(function (s) { return s.key === i.service; })[0] : null;
    var abroad = SEGS.supplierIn === "OUT" || SEGS.recipientIn === "OUT";
    var tt = i.telecomType;
    show("telecomType-f", !!(cat && cat.telecom));
    var placeLabel = cat ? cat.place : null;
    if (cat && cat.telecom) placeLabel = { fixed: "Where the line, circuit, cable or dish antenna is installed", prepaidAgent: "Address of the selling agent, re-seller or distributor on your records", prepaidDirect: "Where the pre-payment is received or the voucher sold" }[tt] || null;
    if (cat && cat.key === "goodstransport" && abroad) placeLabel = null;
    show("placeState-f", !!placeLabel);
    if (placeLabel) $("placeState-l").textContent = placeLabel;
    show("multi-f", !!(cat && cat.multi && (!cat.telecom || tt === "fixed")));
    $("multi-l").textContent = cat && cat.telecom ? "A leased circuit installed in more than one State, for one consolidated amount" : "In more than one State or Union territory";
    show("alsoOutside-f", !!(cat && cat.outside && abroad));
    show("remote-f", !!(cat && cat.remote && abroad));
    show("tempImport-f", !!(cat && cat.tempImport && abroad));
    show("future-f", !!(cat && cat.future && !abroad));
    show("courier-f", !!(cat && cat.courier && abroad));
    show("destOut-f", !!(cat && cat.dest && !abroad));
    var preOct23 = i.date && i.date < P.D_2023;
    show("destState-f", !!(cat && cat.dest && abroad && preOct23 && !i.courier));
    show("epay-f", !!(cat && cat.telecom && /^prepaid/.test(tt)));
    show("bankAccount-f", !!(cat && cat.bank && abroad));
  }

  // ---- render the result ----
  var last = null;
  function list(id, items) {
    var ul = $(id); ul.textContent = "";
    items.forEach(function (t) { ul.appendChild(el("li", null, t)); });
  }
  function render() {
    layout();
    var r = P.decide(read());
    last = r;
    show("pending", !r.ok);
    show("answer", r.ok);
    $("save").disabled = !r.ok || storeBroken;
    $("copy").disabled = !r.ok;
    $("print-note").textContent = P.recordText(r, $("ref").value.trim());
    if (!r.ok) { list("errors", r.errors); return; }
    $("pos").textContent = r.posLabel;
    $("pos-sec").textContent = r.place.section;
    $("pos-why").textContent = r.place.why;
    $("tax").textContent = r.tax.label;
    $("tax-sec").textContent = r.tax.section ? r.tax.section + " —" : "";
    $("tax-why").textContent = r.tax.why;
    list("warnings", r.warnings);
    list("notes", r.notes);
  }

  // ---- segmented buttons ----
  function setSeg(key, v) {
    SEGS[key] = v;
    document.querySelectorAll('.seg[data-key="' + key + '"] button').forEach(function (b) { b.setAttribute("aria-pressed", String(b.getAttribute("data-v") === v)); });
  }
  document.querySelectorAll(".seg[data-key]").forEach(function (g) {
    var key = g.getAttribute("data-key"); SEGS[key] = "";
    g.addEventListener("click", function (e) {
      var b = e.target.closest("button"); if (!b) return;
      var v = b.getAttribute("data-v");
      if (SEGS[key] === v) return;
      if (key === "kind") clear(["goodsTrade", "goodsMode", "goodsState", "billToState", "service"].concat(SERVICE_DEPENDENT));
      if (key === "recipientIn" || key === "recipientRegistered") clear(["recipientState", "recipientGstin", "recipientSez"]);
      if (key === "supplierIn") clear(["supplierState", "supplierGstin", "supplierSez"]);
      setSeg(key, v);
      render();
    });
  });

  $("service").addEventListener("change", function () { clear(SERVICE_DEPENDENT); render(); });
  $("telecomType").addEventListener("change", function () { clear(["placeState", "multi", "epay"]); render(); });
  $("goodsTrade").addEventListener("change", function () { clear(["goodsMode", "goodsState", "billToState"]); render(); });
  $("goodsMode").addEventListener("change", function () { clear(["goodsState", "billToState"]); render(); });
  $("form").addEventListener("input", render);
  $("ref").addEventListener("input", render);
  $("form").addEventListener("change", render);
  $("form").addEventListener("submit", function (e) { e.preventDefault(); });

  function localToday() { // "today" is taken when the button is pressed, in local time
    var d = new Date();
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  }
  $("today").addEventListener("click", function () { $("date").value = localToday(); render(); });
  $("reset").addEventListener("click", function () {
    clear(SELECTS.concat(TEXTS, CHECKS));
    Object.keys(SEGS).forEach(function (k) { setSeg(k, ""); });
    $("ref").value = ""; status("");
    render();
  });

  // ---- notes: copy, print, save ----
  function status(t, bad) { var s = $("status"); s.textContent = t; s.className = "status" + (bad ? " bad" : ""); }
  $("copy").addEventListener("click", function () {
    if (!last || !last.ok) return;
    var text = P.recordText(last, $("ref").value.trim());
    if (!navigator.clipboard) { status("This browser does not allow copying here. Use Print or Save instead.", true); return; }
    navigator.clipboard.writeText(text).then(function () { status("Note copied."); }, function () { status("Copy was blocked by the browser. Use Print or Save instead.", true); });
  });
  $("print").addEventListener("click", function () { window.print(); });

  var notes = [], storeBroken = false;
  function loadNotes() {
    var raw;
    try { raw = localStorage.getItem(KEY); } catch (e) { return fail("This browser blocks local storage, so notes cannot be saved here. Use Copy or Print."); }
    if (raw == null) { notes = []; return; }
    try {
      var v = JSON.parse(raw);
      if (!Array.isArray(v) || v.some(function (n) { return !n || typeof n.text !== "string" || typeof n.savedAt !== "string"; })) throw new Error("bad shape");
      notes = v;
    } catch (e) {
      // Never overwrite a store we could not read: the user may still recover it.
      fail("The saved notes in this browser could not be read (the stored data is damaged). Nothing was changed and saving is switched off so they are not overwritten. To start a new list, clear this site’s data in the browser settings.");
    }
  }
  function fail(msg) { storeBroken = true; notes = []; $("store-error").textContent = msg; $("store-error").hidden = false; $("download").disabled = true; }
  function writeNotes(next) {
    try { localStorage.setItem(KEY, JSON.stringify(next)); } catch (e) { status("Could not save: the browser refused to store the note (storage full or blocked). Nothing was saved.", true); return false; }
    notes = next; // memory changes only after the write succeeded
    return true;
  }
  function drawNotes() {
    var ol = $("saved"); ol.textContent = "";
    $("saved-empty").hidden = notes.length > 0 || storeBroken;
    notes.slice().reverse().forEach(function (n) {
      var li = el("li", "note-card");
      var head = el("div", "nh");
      head.appendChild(el("b", null, (n.ref || "No reference") + " · " + n.posLabel + " · " + n.taxLabel));
      head.appendChild(el("span", "hint", "supply " + n.date + " · saved " + new Date(n.savedAt).toLocaleString()));
      li.appendChild(head);
      var pre = el("pre", null, n.text); pre.tabIndex = 0; pre.setAttribute("aria-label", "Saved note " + (n.ref || ""));
      li.appendChild(pre);
      var del = el("button", "btn ghost", "Delete this note"); del.type = "button";
      del.addEventListener("click", function () {
        if (!confirm("Delete the note " + (n.ref || "with no reference") + "? This cannot be undone.")) return;
        if (writeNotes(notes.filter(function (x) { return x.id !== n.id; }))) { drawNotes(); status("Note deleted."); }
      });
      li.appendChild(del);
      ol.appendChild(li);
    });
  }
  $("save").addEventListener("click", function () {
    if (!last || !last.ok || storeBroken) return;
    var ref = $("ref").value.trim(), now = new Date();
    var n = { id: now.getTime() + "-" + Math.random().toString(36).slice(2, 8), ref: ref, savedAt: now.toISOString(), date: last.input.date,
      posLabel: last.posLabel, taxLabel: last.tax.label, text: P.recordText(last, ref) };
    if (writeNotes(notes.concat([n]))) { drawNotes(); status("Saved in this browser."); }
  });
  $("download").addEventListener("click", function () {
    if (!notes.length) { status("There are no saved notes to download.", true); return; }
    var body = notes.map(function (n) { return n.text + "\n(saved " + n.savedAt + ", UTC)"; }).join("\n\n----\n\n");
    var a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([body + "\n"], { type: "text/plain" }));
    a.download = "place-of-supply-notes.txt"; // no reference or GSTIN in the file name
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
  });

  loadNotes();
  drawNotes();
  render();
})();
