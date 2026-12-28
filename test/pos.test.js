"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const P = require("../assets/pos.js");

// State codes used below: 27 Maharashtra, 29 Karnataka, 33 Tamil Nadu, 07 Delhi, 04 Chandigarh, 38 Ladakh.
const base = { date: "2026-12-01", supplierIn: "IN", supplierState: "27", recipientIn: "IN", recipientRegistered: "yes", recipientState: "29" };
const svc = (over) => P.decide(Object.assign({}, base, { kind: "services", service: "general" }, over));
const goods = (over) => P.decide(Object.assign({}, base, { kind: "goods", goodsTrade: "domestic", goodsMode: "movement", goodsState: "29" }, over));
function ok(r) { assert.equal(r.ok, true, "expected a result, got errors: " + r.errors.join(" | ")); return r; }
function refused(r, re) {
  assert.equal(r.ok, false); assert.equal(r.pos, null); assert.equal(r.tax, null);
  if (re) assert.ok(r.errors.some((e) => re.test(e)), "no error matching " + re + " in " + JSON.stringify(r.errors));
}

// ---- Risk 1: the wrong "location" is used (delivery vs bill-to vs GSTIN vs invoice address) ----
test("bill-to-ship-to: place of supply is the third person's principal place of business, not the delivery State", () => {
  const r = ok(goods({ goodsMode: "billto", goodsState: "33", billToState: "29" }));
  assert.equal(r.pos, "29");
  assert.equal(r.place.section, "IGST Act s. 10(1)(b)");
  assert.equal(r.tax.code, "IGST");
  assert.ok(r.notes.some((n) => /Tamil Nadu/.test(n) && /not the delivery State/.test(n)));
});

test("bill-to-ship-to with the third person in the supplier's own State is intra-State even though goods leave it", () => {
  const r = ok(goods({ goodsMode: "billto", goodsState: "29", billToState: "27", recipientState: "27" }));
  assert.equal(r.pos, "27");
  assert.equal(r.tax.code, "CGST+SGST");
  assert.equal(r.tax.section, "IGST Act s. 8(1)");
});

test("goods moved to a registered buyer: where movement ends", () => {
  const r = ok(goods({ goodsState: "29" }));
  assert.equal(r.place.section, "IGST Act s. 10(1)(a)");
  assert.equal(r.pos, "29");
  assert.equal(r.tax.section, "IGST Act s. 7(1)");
});

test("goods to an unregistered buyer from 1 Oct 2023: invoice address (10(1)(ca)); before: delivery location", () => {
  const after = ok(goods({ date: "2023-10-01", recipientRegistered: "no", recipientState: "33", goodsState: "33" }));
  assert.equal(after.place.section, "IGST Act s. 10(1)(ca)");
  assert.equal(after.pos, "33");
  const before = ok(goods({ date: "2023-09-30", recipientRegistered: "no", recipientState: "07", goodsState: "33" }));
  assert.equal(before.place.section, "IGST Act s. 10(1)(a)");
  assert.equal(before.pos, "33");
});

test("unregistered goods buyer, no address on invoice: supplier's location, so CGST + SGST even though goods go elsewhere", () => {
  const r = ok(goods({ recipientRegistered: "no", recipientState: "NONE", goodsState: "29" }));
  assert.equal(r.pos, "27");
  assert.equal(r.tax.code, "CGST+SGST");
});

test("unregistered buyer whose billing State differs from delivery: warns about Circular 209 instead of staying silent", () => {
  const r = ok(goods({ recipientRegistered: "no", recipientState: "07", goodsState: "29" }));
  assert.equal(r.pos, "07");
  assert.ok(r.warnings.some((w) => /Circular 209\/3\/2024-GST/.test(w)));
});

test("services to a registered person: the GSTIN State, and to an unregistered person with no address: supplier State", () => {
  assert.equal(ok(svc({})).pos, "29");
  const u = ok(svc({ recipientRegistered: "no", recipientState: "NONE" }));
  assert.equal(u.place.section, "IGST Act s. 12(2)(b)(ii)");
  assert.equal(u.pos, "27");
  assert.equal(u.tax.code, "CGST+SGST");
  assert.equal(ok(svc({ recipientRegistered: "no", recipientState: "33" })).place.section, "IGST Act s. 12(2)(b)(i)");
});

test("hotel stay in another State for a registered guest: property State, with the credit warning", () => {
  const r = ok(svc({ service: "immovable", placeState: "33" }));
  assert.equal(r.pos, "33");
  assert.equal(r.place.section, "IGST Act s. 12(3)");
  assert.equal(r.tax.code, "IGST");
  assert.ok(r.warnings.some((w) => /GSTR-2B/.test(w)));
});

test("event: registered recipient = its location; unregistered = where held; unregistered abroad event = recipient location", () => {
  assert.equal(ok(svc({ service: "event", placeState: "33" })).pos, "29");
  assert.equal(ok(svc({ service: "event", placeState: "33", recipientRegistered: "no", recipientState: "07" })).pos, "33");
  const abroad = ok(svc({ service: "event", placeState: "OUT", recipientRegistered: "no", recipientState: "07" }));
  assert.equal(abroad.pos, "07");
  assert.equal(abroad.place.section, "IGST Act s. 12(7)(ii)");
});

test("transport of goods: registered = recipient; unregistered = where handed over", () => {
  assert.equal(ok(svc({ service: "goodstransport", placeState: "33" })).place.section, "IGST Act s. 12(8)(a)");
  const u = ok(svc({ service: "goodstransport", placeState: "33", recipientRegistered: "no", recipientState: "29" }));
  assert.equal(u.pos, "33");
  assert.equal(u.place.section, "IGST Act s. 12(8)(b)");
});

test("passenger transport, future-use ticket with unknown embarkation falls back to s. 12(2)", () => {
  const r = ok(svc({ service: "passenger", future: true, recipientRegistered: "no", recipientState: "NONE" }));
  assert.match(r.place.section, /12\(9\), proviso, so 12\(2\)\(b\)\(ii\)/);
  assert.equal(r.pos, "27");
  assert.equal(ok(svc({ service: "passenger", placeState: "33", recipientRegistered: "no", recipientState: "NONE" })).pos, "33");
});

test("telecom branches", () => {
  assert.equal(ok(svc({ service: "telecom", telecomType: "fixed", placeState: "33" })).place.section, "IGST Act s. 12(11)(a)");
  assert.equal(ok(svc({ service: "telecom", telecomType: "postpaid" })).pos, "29");
  assert.equal(ok(svc({ service: "telecom", telecomType: "prepaidAgent", placeState: "33" })).place.section, "IGST Act s. 12(11)(c)(i)");
  assert.equal(ok(svc({ service: "telecom", telecomType: "prepaidDirect", placeState: "33", epay: true })).place.section, "IGST Act s. 12(11), second proviso");
  assert.equal(ok(svc({ service: "telecom", telecomType: "other", recipientRegistered: "no", recipientState: "NONE" })).pos, "27");
});

// ---- Risk 2: the rule in force on the date of supply is ignored ----
test("intermediary to a foreign client: supplier location until 29 Mar 2026, recipient's (outside India) from 30 Mar 2026", () => {
  const o = { service: "intermediary", recipientIn: "OUT" };
  const before = ok(svc(Object.assign({ date: "2026-03-29" }, o)));
  assert.equal(before.pos, "27");
  assert.equal(before.tax.code, "CGST+SGST");
  assert.match(before.place.section, /13\(8\)\(b\)/);
  const after = ok(svc(Object.assign({ date: "2026-03-30" }, o)));
  assert.equal(after.pos, "OUT");
  assert.equal(after.place.section, "IGST Act s. 13(2)");
  assert.equal(after.tax.section, "IGST Act s. 7(5)(a)");
  assert.ok(after.notes.some((n) => /Finance Act 2026, s\. 157/.test(n)));
});

test("Indian business paying a foreign agent from 30 Mar 2026: import of services, IGST, reverse-charge note", () => {
  const r = ok(svc({ date: "2026-06-01", service: "intermediary", supplierIn: "OUT", supplierState: "" }));
  assert.equal(r.pos, "29");
  assert.equal(r.tax.section, "IGST Act s. 7(4)");
  assert.ok(r.notes.some((n) => /reverse charge/.test(n)));
});

test("cross-border transport of goods: destination until 30 Sep 2023 (s. 13(9)), recipient's location from 1 Oct 2023", () => {
  const o = { service: "goodstransport", recipientIn: "OUT", destState: "29" };
  assert.equal(ok(svc(Object.assign({ date: "2023-09-30" }, o))).pos, "29");
  const after = ok(svc(Object.assign({ date: "2023-10-01" }, o)));
  assert.equal(after.pos, "OUT");
  assert.equal(after.place.section, "IGST Act s. 13(2)");
});

test("domestic transport of goods to a destination abroad: proviso until 30 Sep 2023 only", () => {
  const o = { service: "goodstransport", destOut: true, placeState: "27", recipientRegistered: "no", recipientState: "NONE" };
  assert.equal(ok(svc(Object.assign({ date: "2023-09-30" }, o))).pos, "OUT");
  const after = ok(svc(Object.assign({ date: "2023-10-01" }, o)));
  assert.equal(after.pos, "27");
  assert.equal(after.tax.code, "CGST+SGST");
});

test("dates outside what the tool knows: refused before 26 Jan 2020, warned after the law-read date and from 1 Apr 2027", () => {
  refused(svc({ date: "2020-01-25" }), /2020-01-26/);
  refused(svc({ date: "2026-02-30" }), /real calendar date/);
  refused(svc({ date: "" }), /date of supply/);
  assert.ok(ok(svc({ date: "2027-01-15" })).warnings.some((w) => /after 2026-12-29/.test(w)));
  assert.ok(ok(svc({ date: "2027-04-01" })).warnings.some((w) => /Amendment Bills 2026/.test(w)));
  assert.equal(ok(svc({ date: "2026-12-01" })).warnings.length, 0);
});

// ---- Risk 3: "same State = CGST + SGST" and "foreign client = export" shortcuts ----
test("SEZ unit in the supplier's own State: IGST under s. 7(5)(b), never CGST + SGST", () => {
  const r = ok(svc({ recipientState: "27", recipientSez: true }));
  assert.equal(r.pos, "27");
  assert.equal(r.tax.code, "IGST");
  assert.equal(r.tax.section, "IGST Act s. 7(5)(b)");
  assert.equal(ok(goods({ goodsState: "27", recipientState: "27", supplierSez: true })).tax.code, "IGST");
});

test("Union territory without legislature: CGST + UTGST; Delhi (has a legislature): CGST + SGST", () => {
  assert.equal(ok(svc({ supplierState: "04", recipientState: "04" })).tax.code, "CGST+UTGST");
  assert.equal(ok(svc({ supplierState: "38", recipientState: "38" })).tax.label, "CGST + UTGST");
  assert.equal(ok(svc({ supplierState: "07", recipientState: "07" })).tax.code, "CGST+SGST");
  assert.equal(ok(svc({ supplierState: "04", recipientState: "07" })).tax.code, "IGST");
});

test("foreign client, service performed in the supplier's State (s. 13(3)(b)): CGST + SGST, not an export", () => {
  const r = ok(svc({ service: "personal", recipientIn: "OUT", placeState: "27" }));
  assert.equal(r.place.section, "IGST Act s. 13(3)(b)");
  assert.equal(r.pos, "27");
  assert.equal(r.tax.code, "CGST+SGST");
  assert.ok(!r.notes.some((n) => /zero-rated/.test(n)));
});

test("foreign client, property in another Indian State (s. 13(4)): IGST inter-State, not export", () => {
  const r = ok(svc({ service: "immovable", recipientIn: "OUT", placeState: "33" }));
  assert.equal(r.pos, "33");
  assert.equal(r.tax.section, "IGST Act s. 7(3)");
});

test("place of supply abroad with the recipient in India: IGST and a loud 'not an export'", () => {
  const r = ok(svc({ service: "personal", placeState: "OUT" }));
  assert.equal(r.tax.section, "IGST Act s. 7(5)(a)");
  assert.ok(r.warnings.some((w) => /not an export/.test(w)));
});

test("export and import of goods", () => {
  const ex = ok(goods({ goodsTrade: "export", recipientIn: "OUT" }));
  assert.equal(ex.pos, "OUT");
  assert.equal(ex.place.section, "IGST Act s. 11(b)");
  assert.ok(ex.notes.some((n) => /zero-rated/.test(n)));
  const im = ok(goods({ goodsTrade: "import", supplierIn: "OUT", supplierState: "" }));
  assert.equal(im.pos, "29");
  assert.equal(im.tax.section, "IGST Act s. 7(2)");
  assert.ok(im.notes.some((n) => /Customs/.test(n)));
});

test("work on a foreign client's goods temporarily imported for repair: s. 13(2), outside India; otherwise where performed", () => {
  const t = ok(svc({ service: "goodswork", recipientIn: "OUT", placeState: "27", tempImport: true }));
  assert.equal(t.pos, "OUT");
  const p = ok(svc({ service: "goodswork", recipientIn: "OUT", placeState: "27" }));
  assert.equal(p.pos, "27");
  assert.ok(p.warnings.some((w) => /13\(3\)\(a\)/.test(w)));
});

test("OIDAR: foreign supplier to an unregistered Indian user = IGST, supplier pays under s. 14; both abroad = no Indian GST", () => {
  const r = ok(svc({ service: "oidar", supplierIn: "OUT", supplierState: "", recipientRegistered: "no", recipientState: "33" }));
  assert.equal(r.place.section, "IGST Act s. 13(12)");
  assert.equal(r.tax.code, "IGST");
  assert.ok(r.notes.some((n) => /s\. 14/.test(n)));
  const none = ok(svc({ service: "general", supplierIn: "OUT", supplierState: "", recipientIn: "OUT" }));
  assert.equal(none.tax.code, "NONE");
});

test("banking to an account holder abroad: supplier location (13(8)(a)); hiring transport: supplier location (13(8)(c))", () => {
  assert.equal(ok(svc({ service: "banking", recipientIn: "OUT", bankAccount: true })).pos, "27");
  assert.equal(ok(svc({ service: "banking", recipientIn: "OUT" })).pos, "OUT");
  assert.equal(ok(svc({ service: "hire", recipientIn: "OUT" })).place.section, "IGST Act s. 13(8)(c)");
});

// ---- Risk 4: one confident answer where the law gives none, or a default filling a gap ----
test("property or event in several States: SPLIT, never a single State or tax", () => {
  const r = ok(svc({ service: "immovable", placeState: "33", multi: true }));
  assert.equal(r.pos, "SPLIT");
  assert.equal(r.tax.code, "SPLIT");
  assert.equal(r.tax.section, null);
  assert.equal(ok(svc({ service: "govtad" })).pos, "SPLIT");
  assert.equal(ok(svc({ service: "admission", recipientIn: "OUT", placeState: "33", multi: true })).place.section, "IGST Act s. 13(5) with 13(7)");
  assert.equal(ok(svc({ service: "event", recipientRegistered: "no", recipientState: "NONE", placeState: "33", multi: true })).pos, "SPLIT");
});

test("missing answers are refused, never defaulted", () => {
  refused(svc({ supplierState: "" }), /registration/);
  refused(svc({ recipientState: "" }), /recipient's GSTIN/);
  refused(svc({ recipientRegistered: "" }), /registered/);
  refused(svc({ service: "" }), /kind of service/);
  refused(svc({ service: "personal", placeState: "" }), /actually performed/);
  refused(goods({ goodsMode: "billto", billToState: "" }), /principal place of business/);
  refused(goods({ goodsMode: "" }), /how the goods/);
  refused(svc({ service: "insurance", recipientRegistered: "no", recipientState: "NONE" }), /no fallback/);
  refused(svc({ service: "telecom", telecomType: "" }), /telecom/);
  refused(svc({ service: "immovable", placeState: "OUT", recipientRegistered: "no", recipientState: "NONE" }), /property outside India/);
  refused(P.decide({}));
  refused(P.decide(null));
});

test("unknown recipient location is accepted only for the default rule", () => {
  const r = ok(svc({ recipientIn: "UNKNOWN" }));
  assert.equal(r.pos, "27");
  refused(svc({ recipientIn: "UNKNOWN", service: "event", placeState: "29" }), /only for a service of the default kind/);
  refused(svc({ recipientIn: "UNKNOWN", service: "oidar" }), /13\(12\)/);
  refused(goods({ recipientIn: "UNKNOWN" }));
});

test("contradictions are refused: foreign supplier of goods already in India, SEZ abroad, 13(6) with no Indian place", () => {
  refused(goods({ supplierIn: "OUT" }), /not handled/);
  refused(svc({ recipientIn: "OUT", recipientSez: true }), /SEZ/);
  refused(svc({ service: "event", recipientIn: "OUT", placeState: "OUT", alsoOutside: true }), /13\(6\)/);
  assert.equal(ok(svc({ service: "event", recipientIn: "OUT", placeState: "33", alsoOutside: true })).place.section, "IGST Act s. 13(5) with 13(6)");
});

// ---- Risk 5: a bare verdict with no rule behind it ----
test("every result across a grid of inputs names its place-of-supply rule and either a tax rule or an explanation", () => {
  const states = ["27", "29", "04", "OUT", ""];
  let results = 0;
  for (const kind of ["goods", "services"]) for (const supplierIn of ["IN", "OUT"]) for (const recipientIn of ["IN", "OUT", "UNKNOWN"])
    for (const reg of ["yes", "no"]) for (const rs of ["29", "27", "", "NONE"]) for (const ps of states)
      for (const sub of kind === "goods" ? ["movement", "billto", "nomove", "installed", "onboard", "import", "export"] : P.SERVICES.map((s) => s.key))
        for (const date of ["2023-09-30", "2026-03-29", "2026-12-01"]) {
          const goodsTrade = sub === "import" || sub === "export" ? sub : "domestic";
          const r = P.decide({ date, kind, supplierIn, supplierState: "27", recipientIn, recipientRegistered: reg, recipientState: rs,
            goodsTrade, goodsMode: sub, goodsState: ps, billToState: ps, service: sub, placeState: ps, destState: ps, telecomType: "other" });
          if (r.ok) {
            results++;
            assert.match(r.place.section, /^IGST Act s\. 1[0-3]\(/);
            assert.ok(r.place.why.length > 20);
            assert.ok(r.posLabel && !/unknown/.test(r.posLabel));
            assert.ok(["IGST", "CGST+SGST", "CGST+UTGST", "SPLIT", "NONE"].includes(r.tax.code));
            assert.ok(r.tax.section ? /^IGST Act s\. [78]\(/.test(r.tax.section) : r.tax.why.length > 20);
            assert.equal(r.errors.length, 0);
          } else {
            assert.ok(r.errors.length > 0);
            assert.equal(r.pos, null);
          }
        }
  assert.ok(results > 1000, "grid produced only " + results + " results");
});

test("the invoice-file text carries the inputs, both rules and the read date, and marks a refusal as NOT DETERMINED", () => {
  const t = P.recordText(ok(svc({})), "INV-7");
  assert.match(t, /INV-7/);
  assert.match(t, /Place of supply: Karnataka \(29\)/);
  assert.match(t, /IGST Act s\. 12\(2\)\(a\)/);
  assert.match(t, /IGST Act s\. 7\(3\)/);
  assert.match(t, /2026-12-29/);
  assert.match(P.recordText(svc({ supplierState: "" })), /NOT DETERMINED/);
  // An unanswered question is printed as unanswered, never as a guessed answer.
  const blank = P.recordText(P.decide({}));
  assert.match(blank, /Supply of: not answered/);
  assert.match(blank, /Supplier: not answered/);
  assert.match(blank, /Recipient: not answered/);
  assert.doesNotMatch(blank, /unknown State|Services|Unregistered/);
});

// ---- Risk 6: a typed State that contradicts the GSTIN ----
test("GSTIN prefix must agree with the chosen State", () => {
  refused(svc({ recipientGstin: "33AAAAA0000A1Z5" }), /belongs to Tamil Nadu/);
  refused(svc({ supplierGstin: "29AAAAA0000A1Z5" }), /belongs to Karnataka/);
  assert.equal(ok(svc({ recipientGstin: " 29aaaaa0000a1z5 " })).pos, "29");
  refused(svc({ recipientGstin: "29AAAA" }), /not 15 letters/);
  refused(svc({ recipientGstin: "28AAAAA0000A1Z5", recipientState: "37" }), /before division/);
  refused(svc({ recipientGstin: "99AAAAA0000A1Z5" }), /does not handle/);
  const dd = ok(svc({ recipientGstin: "25AAAAA0000A1Z5", recipientState: "26" }));
  assert.ok(dd.notes.some((n) => /merger/.test(n)));
});

test("an answer to a question the chosen supply does not ask cannot change the result", () => {
  const a = ok(svc({}));
  const b = ok(svc({ placeState: "33", destState: "07", multi: true, future: true, telecomType: "fixed", goodsMode: "billto", billToState: "33" }));
  assert.equal(b.pos, a.pos);
  assert.equal(b.place.section, a.place.section);
  assert.equal(b.tax.code, a.tax.code);
});

// ---- Review fixes (MSME-663 review, 29 Dec 2026) ----
test("review: an unregistered recipient's address left unanswered is refused, not read as 'no address on record'", () => {
  // Goods delivered to Kerala for an unregistered buyer: a blank address must not give the supplier's State and CGST + SGST.
  refused(goods({ supplierState: "29", recipientRegistered: "no", recipientState: "", goodsState: "32" }), /No address on record/);
  refused(svc({ recipientRegistered: "no", recipientState: "" }), /No address on record/);
  refused(svc({ service: "banking", recipientRegistered: "no", recipientState: "" }), /No address on record/);
  // The explicit choice still gives the s. 10(1)(ca) / 12(2)(b)(ii) answer, and the note says so.
  const none = ok(goods({ supplierState: "29", recipientRegistered: "no", recipientState: "NONE", goodsState: "32" }));
  assert.equal(none.pos, "29");
  assert.match(P.recordText(none), /Unregistered, address not on record/);
  // A refused note never prints the unanswered address as an answer.
  assert.match(P.recordText(svc({ recipientRegistered: "no", recipientState: "" })), /Unregistered, address not answered/);
  refused(svc({ recipientRegistered: "yes", recipientState: "NONE" }), /recipient's GSTIN/);
});

test("review: a telecom kind that is not in the list (e.g. an Object property name) is refused by the API", () => {
  for (const t of ["__proto__", "constructor", "toString", "hasOwnProperty"]) refused(svc({ service: "telecom", telecomType: t }), /telecom/);
});

test("review: a supply to an SEZ unit split between States is IGST for every part, not 'compare each State'", () => {
  const r = ok(svc({ service: "telecom", telecomType: "fixed", placeState: "27", multi: true, recipientState: "27", recipientSez: true }));
  assert.equal(r.pos, "SPLIT");
  assert.equal(r.tax.code, "IGST");
  assert.equal(r.tax.section, "IGST Act s. 7(5)(b)");
  assert.ok(r.notes.some((n) => /every part is IGST/.test(n)));
  assert.equal(ok(svc({ service: "immovable", placeState: "27", multi: true, recipientState: "27" })).tax.code, "SPLIT");
});
