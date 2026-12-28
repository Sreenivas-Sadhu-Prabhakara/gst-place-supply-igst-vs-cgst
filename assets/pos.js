/* GST place of supply and IGST vs CGST+SGST — pure logic, no DOM, no network.
   decide(input) applies IGST Act 2017 ss. 10-13 to find the place of supply, then ss. 7-8 to
   say whether the supply is inter-State (IGST) or intra-State (CGST + SGST, or CGST + UTGST).
   Section texts were read on the CBIC tax repository on 29 December 2026; see README.
   Works as a browser global (window.POS) and a CommonJS module. */
(function (root) {
  "use strict";

  var LAW_READ_ON = "2026-12-29";
  // Earliest date handled: Dadra and Nagar Haveli and Daman and Diu merged on 26 January 2020,
  // after Ladakh got its own GST code. Before then the State map below is wrong.
  var MIN_DATE = "2020-01-26";
  // IGST (Amendment) Act 2023 (clause 10(1)(ca)) and Finance Act 2023 ss. 160-162 (12(8) proviso and
  // 13(9) omitted): in force 1 October 2023 (Notification 02/2023-Integrated Tax; 28/2023-Central Tax).
  var D_2023 = "2023-10-01";
  // Finance Act 2026 s. 157 omitted IGST s. 13(8)(b) (intermediary services) with effect from 30 March 2026.
  var D_INTERMEDIARY_GONE = "2026-03-30";
  // CGST/IGST/UTGST Amendment Bills 2026 (introduced 21 December 2026, not law) expect to start here.
  var D_BILLS_2026 = "2027-04-01";

  // GST State codes. kind: S = State, L = Union territory with its own legislature (SGST applies),
  // U = Union territory without a legislature (UTGST applies).
  var STATES = [
    ["01", "Jammu and Kashmir", "L"], ["02", "Himachal Pradesh", "S"], ["03", "Punjab", "S"],
    ["04", "Chandigarh", "U"], ["05", "Uttarakhand", "S"], ["06", "Haryana", "S"], ["07", "Delhi", "L"],
    ["08", "Rajasthan", "S"], ["09", "Uttar Pradesh", "S"], ["10", "Bihar", "S"], ["11", "Sikkim", "S"],
    ["12", "Arunachal Pradesh", "S"], ["13", "Nagaland", "S"], ["14", "Manipur", "S"], ["15", "Mizoram", "S"],
    ["16", "Tripura", "S"], ["17", "Meghalaya", "S"], ["18", "Assam", "S"], ["19", "West Bengal", "S"],
    ["20", "Jharkhand", "S"], ["21", "Odisha", "S"], ["22", "Chhattisgarh", "S"], ["23", "Madhya Pradesh", "S"],
    ["24", "Gujarat", "S"], ["26", "Dadra and Nagar Haveli and Daman and Diu", "U"], ["27", "Maharashtra", "S"],
    ["29", "Karnataka", "S"], ["30", "Goa", "S"], ["31", "Lakshadweep", "U"], ["32", "Kerala", "S"],
    ["33", "Tamil Nadu", "S"], ["34", "Puducherry", "L"], ["35", "Andaman and Nicobar Islands", "U"],
    ["36", "Telangana", "S"], ["37", "Andhra Pradesh", "S"], ["38", "Ladakh", "U"]
  ];
  var BY_CODE = {};
  STATES.forEach(function (s) { BY_CODE[s[0]] = { code: s[0], name: s[1], kind: s[2] }; });
  var OUT = "OUT";
  var NO_ADDRESS = "NONE"; // the explicit answer "No address on record" for an unregistered recipient

  function stateName(code) {
    if (code === OUT) return "Outside India";
    var s = BY_CODE[code];
    return s ? s.name + " (" + s.code + ")" : "unknown State " + JSON.stringify(code);
  }
  function isState(code) { return Object.prototype.hasOwnProperty.call(BY_CODE, code); }
  function isPlace(code) { return code === OUT || isState(code); }

  // The State a GSTIN was issued in. Checks shape only (15 characters, two-digit code first);
  // the check digit is not verified here (the GSTIN Bulk Validator in Open MSME does that).
  function gstinState(raw) {
    var g = String(raw == null ? "" : raw).replace(/\s+/g, "").toUpperCase();
    if (!g) return { empty: true };
    if (!/^[0-9]{2}[0-9A-Z]{13}$/.test(g)) return { error: "“" + raw + "” is not 15 letters and digits starting with a two-digit State code." };
    var c = g.slice(0, 2);
    if (c === "25") return { code: "26", note: "GSTIN starts 25, the code for Daman and Diu before the 2020 merger; it is read as Dadra and Nagar Haveli and Daman and Diu (26)." };
    if (c === "28") return { error: "GSTIN starts 28, the code for Andhra Pradesh before division; GSTINs in Andhra Pradesh start 37. Check the number." };
    if (c === "97" || c === "99") return { error: "GSTIN starts " + c + " (Other Territory or Centre jurisdiction): this tool does not handle it." };
    if (!isState(c)) return { error: "GSTIN starts " + c + ", which is not a GST State code." };
    return { code: c };
  }

  function validDate(s) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(s))) return false;
    var d = new Date(s + "T00:00:00Z");
    return !isNaN(d) && d.toISOString().slice(0, 10) === s;
  }
  // Valid ISO dates compare correctly as strings.
  function onOrAfter(date, from) { return date >= from; }

  var SECTION_TEXT = {
    "7(2)": "goods imported into India, till they cross the customs frontier, are an inter-State supply",
    "7(3)": "services where the supplier and the place of supply are in different States or Union territories are an inter-State supply",
    "7(1)": "goods where the supplier and the place of supply are in different States or Union territories are an inter-State supply",
    "7(4)": "services imported into India are an inter-State supply",
    "7(5)(a)": "a supplier located in India with the place of supply outside India makes an inter-State supply",
    "7(5)(b)": "a supply to or by an SEZ developer or SEZ unit is an inter-State supply",
    "8(1)": "goods where the supplier and the place of supply are in the same State or Union territory are an intra-State supply",
    "8(2)": "services where the supplier and the place of supply are in the same State or Union territory are an intra-State supply"
  };

  // Service categories. "place" is the label of the one location question the category asks;
  // flags name the extra questions. Order = the order shown in the form.
  var SERVICES = [
    { key: "general", label: "Any other service (none of the kinds below)" },
    { key: "immovable", label: "Immovable property: work on it, rights to use it, hotel or home-stay lodging, venue for a function, and services ancillary to these", place: "Where the property, boat or vessel is (or will be)", multi: true, outside: true },
    { key: "personal", label: "Restaurant or catering, personal grooming, fitness, beauty treatment, health service", place: "Where the service is actually performed", outside: true },
    { key: "presence", label: "Another service that needs the individual customer physically present with you", place: "Where the service is actually performed", outside: true },
    { key: "goodswork", label: "Work on goods the customer makes physically available (repair, testing, job work, treatment)", place: "Where the work is performed (if done remotely by electronic means: where the goods are)", outside: true, remote: true, tempImport: true },
    { key: "training", label: "Training and performance appraisal", place: "Where the training is actually performed" },
    { key: "admission", label: "Admission to an event, amusement park or similar place", place: "Where the event is held or the park is", multi: true, outside: true },
    { key: "event", label: "Organising an event, conference, fair or exhibition, services ancillary to it, or assigning sponsorship", place: "Where the event is actually held", multi: true, outside: true },
    { key: "goodstransport", label: "Transport of goods, including mail and courier", place: "Where the goods are handed over for transport", dest: true, courier: true },
    { key: "passenger", label: "Passenger transport", place: "Where the passenger embarks for the continuous journey", future: true },
    { key: "onboard", label: "Service on board a vessel, aircraft, train or motor vehicle", place: "First scheduled point of departure of the conveyance for the journey" },
    { key: "telecom", label: "Telecommunication, internet, data transfer, broadcasting, cable or DTH", telecom: true, multi: true },
    { key: "banking", label: "Banking and other financial services, including stock broking", bank: true },
    { key: "insurance", label: "Insurance" },
    { key: "govtad", label: "Advertising for a Government, statutory body or local authority, for States named in the contract" },
    { key: "intermediary", label: "Agent, broker or other intermediary arranging a supply between other persons" },
    { key: "hire", label: "Hiring out a means of transport (yachts included, aircraft and vessels not) for up to one month" },
    { key: "oidar", label: "Online information and database access or retrieval (OIDAR): digital services delivered over the internet" }
  ];
  var SERVICE_BY_KEY = {};
  SERVICES.forEach(function (s) { SERVICE_BY_KEY[s.key] = s; });

  var TELECOM = {
    fixed: "Fixed line, leased circuit, internet leased circuit, cable or dish antenna",
    postpaid: "Mobile or internet, post-paid",
    prepaidAgent: "Pre-paid (SIM, recharge voucher), supplied through a selling agent, re-seller or distributor",
    prepaidDirect: "Pre-paid, supplied by any person to the final subscriber",
    other: "Any other telecom or broadcasting case"
  };

  // A determination step: where the place of supply is and which words of the Act put it there.
  function at(pos, section, why) { return { pos: pos, section: section, why: why }; }
  function split(section, why) { return { pos: "SPLIT", section: section, why: why }; }

  // ---- s. 10 and s. 11: goods ----
  function goodsRule(i, c) {
    if (i.goodsTrade === "import") {
      if (!c.needState(i.recipientState, "the importer's State (the recipient's State)")) return null;
      return at(i.recipientState, "11(a)", "goods imported into India: the location of the importer");
    }
    if (i.goodsTrade === "export") return at(OUT, "11(b)", "goods exported from India: the location outside India");
    if (i.goodsTrade !== "domestic") { c.err("Say whether the goods stay in India, are imported or are exported."); return null; }
    var m = i.goodsMode, g = i.goodsState;
    if (m === "onboard") {
      if (!c.needState(g, "where the goods are taken on board")) return null;
      return at(g, "10(1)(e)", "goods supplied on board a conveyance: the location at which they are taken on board");
    }
    if (m === "installed") {
      if (!c.needState(g, "where the goods are assembled or installed")) return null;
      return at(g, "10(1)(d)", "goods assembled or installed at site: the place of installation or assembly");
    }
    if (m === "billto") {
      if (!c.needState(i.billToState, "the principal place of business of the third person who directed the delivery")) return null;
      if (isState(g) && g !== i.billToState) c.note("The goods go to " + stateName(g) + ", but under s. 10(1)(b) the third person is deemed to have received them: the place of supply is its principal place of business, not the delivery State.");
      c.note("Clause 10(1)(ca) (unregistered buyers) overrides only clauses (a) and (c), not this clause (b).");
      return at(i.billToState, "10(1)(b)", "goods delivered to the recipient or another person on the direction of a third person: deemed received by that third person, at its principal place of business");
    }
    if (m !== "movement" && m !== "nomove") { c.err("Say how the goods are delivered."); return null; }
    if (!c.needState(g, m === "movement" ? "where the movement of the goods ends for delivery" : "where the goods are when delivered")) return null;
    if (i.recipientRegistered === "no" && onOrAfter(i.date, D_2023)) {
      if (i.recipientIn === OUT) {
        c.warn("Clause 10(1)(ca) places goods sold to an unregistered person at the address recorded on the invoice. For a buyer outside India this tool does not apply (ca); it uses clause " + (m === "movement" ? "(a)" : "(c)") + ". Check with an adviser.");
      } else if (isState(i.recipientState)) {
        if (i.recipientState !== g) c.warn("You gave the buyer's address as " + stateName(i.recipientState) + " but the goods are delivered in " + stateName(g) + ". If the invoice records the delivery address, the place of supply is the delivery State (CBIC Circular 209/3/2024-GST, 26 June 2024). Change the address answer if so.");
        return at(i.recipientState, "10(1)(ca)", "goods to an unregistered person: the location as per the buyer's address recorded on the invoice");
      } else {
        return at(i.supplierState, "10(1)(ca)", "goods to an unregistered person with no address recorded on the invoice: the location of the supplier");
      }
    }
    if (m === "movement") return at(g, "10(1)(a)", "the location of the goods when their movement terminates for delivery to the recipient");
    return at(g, "10(1)(c)", "goods not moved: their location at the time of delivery to the recipient");
  }

  // ---- s. 12: services, supplier and recipient both in India ----
  function serviceInIndia(i, c, cat) {
    var reg = i.recipientRegistered === "yes", rs = i.recipientState, p = i.placeState;
    function dflt() {
      if (reg) return at(rs, "12(2)(a)", "services to a registered person: the location of that person (the State of its registration that receives the supply)");
      if (isState(rs)) return at(rs, "12(2)(b)(i)", "services to an unregistered person whose address is on record: the location of the recipient");
      return at(i.supplierState, "12(2)(b)(ii)", "services to an unregistered person with no address on record: the location of the supplier");
    }
    var fromS13 = { presence: "13(3)(b)", goodswork: "13(3)(a)", intermediary: "13(8)(b)", hire: "13(8)(c)", oidar: "13(12)" };
    switch (cat.key) {
      case "general": return dflt();
      case "presence": case "goodswork": case "intermediary": case "hire": case "oidar":
        c.note("The special rule for this kind of service (s. " + fromS13[cat.key] + ") is in section 13, which applies only when the supplier or the recipient is outside India. Both are in India, so the default rule in s. 12(2) applies.");
        return dflt();
      case "immovable":
        if (!c.needPlace(p, cat.place)) return null;
        if (i.multi) return split("12(3), Explanation", "the property is in more than one State or Union territory: the supply is made in each, in proportion to the value for each");
        if (p === OUT) {
          if (!c.needState(rs, "the recipient's location (property outside India)")) return null;
          return at(rs, "12(3), proviso", "immovable property, boat or vessel outside India: the location of the recipient");
        }
        return at(p, "12(3)", "services directly in relation to immovable property, lodging, or a function venue: where the property, boat or vessel is located");
      case "personal":
        if (!c.needPlace(p, cat.place)) return null;
        return at(p, "12(4)", "restaurant, catering, grooming, fitness, beauty or health service: where the service is actually performed");
      case "training":
        if (reg) return at(rs, "12(5)(a)", "training and performance appraisal to a registered person: the location of that person");
        if (!c.needPlace(p, cat.place)) return null;
        return at(p, "12(5)(b)", "training and performance appraisal to an unregistered person: where the service is actually performed");
      case "admission":
        if (!c.needPlace(p, cat.place)) return null;
        if (i.multi) c.warn("Section 12(6) has no rule for admission to an event in several States. This tool uses the place you chose; check the split with an adviser.");
        return at(p, "12(6)", "admission to an event, amusement park or similar place: where the event is held or the park is located");
      case "event":
        if (reg) {
          if (i.multi) c.warn("The event is in more than one State. The Explanation to s. 12(7) splits a consolidated charge between the States; this tool applies clause (i) (registered recipient) and does not split. Check whether the Explanation applies to your contract.");
          return at(rs, "12(7)(i)", "organising an event, its ancillary services or sponsorship, to a registered person: the location of that person");
        }
        if (!c.needPlace(p, cat.place)) return null;
        if (i.multi) return split("12(7), Explanation", "the event is in more than one State and a consolidated amount is charged: the supply is in each State, in proportion to the value for each");
        if (p === OUT) {
          if (!c.needState(rs, "the recipient's location (event outside India)")) return null;
          return at(rs, "12(7)(ii)", "event held outside India, recipient unregistered: the location of the recipient");
        }
        return at(p, "12(7)(ii)", "organising an event for an unregistered person: where the event is actually held");
      case "goodstransport":
        if (i.destOut && !onOrAfter(i.date, D_2023)) return at(OUT, "12(8), proviso (omitted from 1 October 2023)", "transport of goods to a place outside India: the place of destination of the goods");
        if (i.destOut) c.note("The proviso to s. 12(8) (destination outside India) was omitted by the Finance Act 2023, s. 161, from 1 October 2023: the destination no longer decides it.");
        if (reg) return at(rs, "12(8)(a)", "transport of goods, including mail or courier, to a registered person: the location of that person");
        if (!c.needPlace(p, cat.place)) return null;
        return at(p, "12(8)(b)", "transport of goods to an unregistered person: where the goods are handed over for transport");
      case "passenger":
        c.note("A return journey is a separate journey under the Explanation to s. 12(9), even on one ticket.");
        if (i.future) {
          var d = dflt();
          d.section = "12(9), proviso, so " + d.section;
          d.why = "right to passage for future use with the point of embarkation unknown: the default rule. " + d.why;
          return d;
        }
        if (reg) return at(rs, "12(9)(a)", "passenger transport to a registered person: the location of that person");
        if (!c.needPlace(p, cat.place)) return null;
        return at(p, "12(9)(b)", "passenger transport to an unregistered person: where the passenger embarks for a continuous journey");
      case "onboard":
        if (!c.needPlace(p, cat.place)) return null;
        return at(p, "12(10)", "services on board a conveyance: the first scheduled point of departure for the journey");
      case "telecom": return telecom(i, c);
      case "banking":
        if (isState(rs)) return at(rs, "12(12)", "banking and financial services: the location of the recipient on the supplier's records");
        return at(i.supplierState, "12(12), proviso", "banking and financial services, recipient's location not on record: the location of the supplier");
      case "insurance":
        if (reg) return at(rs, "12(13)(a)", "insurance to a registered person: the location of that person");
        if (!isState(rs)) { c.err("Section 12(13)(b) places insurance to an unregistered person at the recipient's location on your records, and has no fallback. Enter that State."); return null; }
        return at(rs, "12(13)(b)", "insurance to an unregistered person: the location of the recipient on the supplier's records");
      case "govtad":
        return split("12(14)", "advertising to a Government, statutory body or local authority: the supply is in each State named in the contract, in proportion to the dissemination there");
    }
    c.err("Choose what kind of service this is.");
    return null;
  }

  function telecom(i, c) {
    var rs = i.recipientState, p = i.placeState, t = i.telecomType;
    if (!Object.prototype.hasOwnProperty.call(TELECOM, t)) { c.err("Choose the kind of telecom or broadcasting service."); return null; }
    if (t === "fixed") {
      if (!c.needPlace(p, "where the line, circuit, cable or dish antenna is installed")) return null;
      if (i.multi) return split("12(11), Explanation", "a leased circuit installed in more than one State for a consolidated amount: the supply is in each State, in proportion to the value for each");
      return at(p, "12(11)(a)", "fixed line, leased circuit, cable or dish antenna: where it is installed for receipt of the service");
    }
    if (t === "postpaid") {
      if (!c.needState(rs, "the billing address of the recipient on your records")) return null;
      return at(rs, "12(11)(b)", "post-paid mobile or internet: the billing address of the recipient on the supplier's records");
    }
    if ((t === "prepaidAgent" || t === "prepaidDirect") && i.epay) {
      if (!c.needState(rs, "the recipient's location on your records (recharge paid electronically)")) return null;
      return at(rs, "12(11), second proviso", "pre-paid service or recharge paid through internet banking or another electronic mode: the location of the recipient on the supplier's records");
    }
    if (t === "prepaidAgent") {
      if (!c.needState(p, "the address of the selling agent, re-seller or distributor on your records")) return null;
      return at(p, "12(11)(c)(i)", "pre-paid through a selling agent, re-seller or distributor: the address of that agent on the supplier's records");
    }
    if (t === "prepaidDirect") {
      if (!c.needState(p, "where the pre-payment is received or the voucher is sold")) return null;
      return at(p, "12(11)(c)(ii)", "pre-paid, sold to the final subscriber: where the pre-payment is received or the voucher sold");
    }
    if (isState(rs)) return at(rs, "12(11)(d)", "other telecom cases: the address of the recipient on the supplier's records");
    return at(i.supplierState, "12(11)(d), first proviso", "other telecom cases, recipient's address not on record: the location of the supplier");
  }

  // ---- s. 13: services, supplier or recipient outside India ----
  function serviceAcrossBorder(i, c, cat) {
    var p = i.placeState, rs = i.recipientState;
    var supplierLoc = i.supplierIn === OUT ? OUT : i.supplierState;
    function recipientLoc(section, why) {
      section = section || "13(2)";
      why = why || "the default rule for services crossing the border: the location of the recipient";
      if (i.recipientIn === OUT) return at(OUT, section, why);
      if (i.recipientIn === "UNKNOWN") return at(supplierLoc, "13(2), proviso", "the recipient's location is not available in the ordinary course of business: the location of the supplier");
      if (!c.needState(rs, "the recipient's State")) return null;
      return at(rs, section, why);
    }
    function performed(section, why) {
      if (!c.needPlace(p, SERVICE_BY_KEY[cat.key].place)) return null;
      if (i.multi) return split(section + " with 13(7)", "supplied in more than one State or Union territory: the supply is in each, in proportion to the value for each");
      if (i.alsoOutside) {
        if (p === OUT) { c.err("You said the service is also supplied outside India: under s. 13(6) choose the State in India where part of it is supplied."); return null; }
        return at(p, section + " with 13(6)", why + "; supplied at more than one location including one in India, so the location in India");
      }
      return at(p, section, why);
    }
    switch (cat.key) {
      case "general": return recipientLoc();
      case "training":
        c.note("If the trainees must be physically present with you, choose “Another service that needs the individual customer physically present” instead (s. 13(3)(b)).");
        return recipientLoc();
      case "telecom": case "insurance": case "govtad":
        c.note("Section 13 has no special rule for this kind of service, so the default rule in s. 13(2) applies.");
        return recipientLoc();
      case "immovable": return performed("13(4)", "services directly in relation to immovable property, or hotel accommodation: where the property is located");
      case "personal": case "presence": return performed("13(3)(b)", "a service that needs the individual recipient physically present with the supplier: where it is actually performed");
      case "goodswork":
        if (i.tempImport) return recipientLoc("13(3)(a), second proviso, so 13(2)", "goods temporarily imported into India for repair or other treatment and re-exported without other use: clause (a) does not apply, so the default rule, the location of the recipient");
        c.warn("Watch: the GST Council has proposed removing s. 13(3)(a). It is still law as read on " + LAW_READ_ON + "; check before relying on it for a later date.");
        if (i.remote) return performed("13(3)(a), first proviso", "work on goods done remotely by electronic means: where the goods are situated when the service is supplied");
        return performed("13(3)(a)", "work on goods made physically available by the recipient: where the service is actually performed");
      case "admission": case "event": return performed("13(5)", "admission to or organisation of an event, and ancillary services: where the event is actually held");
      case "goodstransport":
        if (!onOrAfter(i.date, D_2023) && !i.courier) {
          if (!c.needPlace(i.destState, "the destination of the goods")) return null;
          return at(i.destState, "13(9) (omitted from 1 October 2023)", "transport of goods other than by mail or courier: the place of destination of the goods");
        }
        if (!i.courier) c.note("Section 13(9) (destination of the goods) was omitted by the Finance Act 2023, s. 162, from 1 October 2023; the default rule in s. 13(2) applies.");
        return recipientLoc();
      case "passenger":
        if (!c.needPlace(p, SERVICE_BY_KEY.passenger.place)) return null;
        return at(p, "13(10)", "passenger transport: where the passenger embarks for a continuous journey");
      case "onboard":
        if (!c.needPlace(p, SERVICE_BY_KEY.onboard.place)) return null;
        return at(p, "13(11)", "services on board a conveyance: the first scheduled point of departure for the journey");
      case "banking":
        if (i.bankAccount) return at(supplierLoc, "13(8)(a)", "services of a banking company, financial institution or NBFC to account holders: the location of the supplier");
        return recipientLoc();
      case "intermediary":
        if (!onOrAfter(i.date, D_INTERMEDIARY_GONE)) return at(supplierLoc, "13(8)(b) (omitted from 30 March 2026)", "intermediary services: the location of the supplier");
        c.note("Section 13(8)(b) (intermediary services at the supplier's location) was omitted by the Finance Act 2026, s. 157, from 30 March 2026. The default rule in s. 13(2), the recipient's location, applies.");
        return recipientLoc();
      case "hire": return at(supplierLoc, "13(8)(c)", "hiring of means of transport, other than aircraft and vessels, for up to one month: the location of the supplier");
      case "oidar":
        if (i.recipientIn === "UNKNOWN") { c.err("Section 13(12) has no fallback. Decide where the recipient is with its Explanation: the recipient is in India if any two of seven non-contradictory conditions are met (address given online, card issued, billing address, IP address, bank, SIM country code, landline)."); return null; }
        return recipientLoc("13(12)", "online information and database access or retrieval services: the location of the recipient");
    }
    c.err("Choose what kind of service this is.");
    return null;
  }

  // ---- ss. 7 and 8: inter-State or intra-State ----
  function taxType(i, r, c) {
    var sez = !!(i.supplierSez || i.recipientSez);
    function tax(code, label, section) { return { code: code, label: label, section: section, why: SECTION_TEXT[section] || "" }; }
    if (r.pos === "SPLIT" && sez) {
      c.note("The value is still split between the States for the place of supply, but every part is IGST: the supply is to or by an SEZ unit or developer.");
      return tax("IGST", "IGST", "7(5)(b)");
    }
    if (r.pos === "SPLIT") return { code: "SPLIT", label: "No single answer: split the value between the States", section: null, why: "Each State's share is a separate supply: compare each State with the supplier's State as below, part by part." };
    if (i.kind === "goods" && i.goodsTrade === "import") {
      c.note("IGST on imported goods is levied and collected by Customs with the bill of entry (IGST Act s. 5(1), proviso), not on the seller's invoice.");
      return tax("IGST", "IGST", "7(2)");
    }
    var supplierLoc = i.supplierIn === OUT ? OUT : i.supplierState;
    if (supplierLoc === OUT) {
      if (r.pos === OUT) return { code: "NONE", label: "No Indian GST under the IGST Act, as this tool reads it", section: null, why: "The supplier and the place of supply are both outside India. Check with an adviser before relying on this." };
      if (i.recipientIn === "IN") {
        c.note("Import of services: a registered recipient in India usually pays this IGST under reverse charge (IGST Act s. 5(3) and the notification under it)." + (i.kind === "services" && i.service === "oidar" && i.recipientRegistered === "no" ? " For OIDAR to an unregistered recipient in India (a “non-taxable online recipient”), the supplier abroad pays it (s. 14)." : "") + " Check who pays before invoicing.");
        return tax("IGST", "IGST", "7(4)");
      }
      c.warn("Supplier and recipient are both outside India but the place of supply is in India. This tool reads it as an inter-State supply under s. 7(5)(c), with the supplier liable to register. Check with an adviser.");
      return { code: "IGST", label: "IGST", section: "7(5)(c)", why: "a supply in the taxable territory that is not intra-State and not covered elsewhere in s. 7 is an inter-State supply" };
    }
    if (r.pos === OUT) {
      if (i.recipientIn === OUT || (i.kind === "goods" && i.goodsTrade === "export")) {
        c.note("This can be a zero-rated supply (IGST Act s. 16): supplied under bond or Letter of Undertaking without IGST, or with IGST and a refund. " + (i.kind === "services" ? "It is an export of services only if all five conditions of s. 2(6) are met, including payment in convertible foreign exchange or rupees where RBI permits. " : "") + "This tool does not check those conditions.");
      } else {
        c.warn("The place of supply is outside India but the recipient is in India, so this is not an export: IGST is payable.");
      }
      return tax("IGST", "IGST", "7(5)(a)");
    }
    if (sez) return tax("IGST", "IGST", "7(5)(b)");
    if (r.pos === supplierLoc) {
      var ut = BY_CODE[r.pos].kind === "U";
      return tax(ut ? "CGST+UTGST" : "CGST+SGST", ut ? "CGST + UTGST" : "CGST + SGST", i.kind === "goods" ? "8(1)" : "8(2)");
    }
    return tax("IGST", "IGST", i.kind === "goods" ? "7(1)" : "7(3)");
  }

  function str(v) { return v == null ? "" : String(v).trim(); }
  function normalise(raw) {
    raw = raw || {};
    var i = {};
    ["date", "kind", "supplierIn", "supplierState", "supplierGstin", "recipientIn", "recipientRegistered", "recipientState",
      "recipientGstin", "goodsTrade", "goodsMode", "goodsState", "billToState", "service", "placeState", "destState", "telecomType"]
      .forEach(function (k) { i[k] = str(raw[k]); });
    ["supplierSez", "recipientSez", "multi", "alsoOutside", "future", "destOut", "courier", "epay", "bankAccount", "remote", "tempImport"]
      .forEach(function (k) { i[k] = raw[k] === true; });
    return i;
  }

  // decide(input) -> { ok, errors[], warnings[], notes[], pos, posLabel, place: {section, why}, tax: {code, label, section, why} }
  // ok is false whenever any input is missing or contradicts another: then pos and tax are null, never a default.
  function decide(raw) {
    var i = normalise(raw);
    var out = { ok: false, errors: [], warnings: [], notes: [], pos: null, posLabel: "", place: null, tax: null, lawReadOn: LAW_READ_ON, input: i };
    var c = {
      err: function (m) { out.errors.push(m); },
      warn: function (m) { if (out.warnings.indexOf(m) < 0) out.warnings.push(m); },
      note: function (m) { if (out.notes.indexOf(m) < 0) out.notes.push(m); },
      needState: function (v, what) { if (isState(v)) return true; out.errors.push("Choose " + what + " (a State or Union territory in India)."); return false; },
      needPlace: function (v, what) { if (isPlace(v)) return true; out.errors.push("Choose " + what.charAt(0).toLowerCase() + what.slice(1) + "."); return false; }
    };

    if (!validDate(i.date)) c.err("Enter the date of supply (the time of supply) as a real calendar date.");
    else if (i.date < MIN_DATE) c.err("This tool handles supplies from " + MIN_DATE + " (after the Dadra and Nagar Haveli and Daman and Diu merger). Earlier supplies used a different State map.");
    if (i.kind !== "goods" && i.kind !== "services") c.err("Choose goods or services.");
    var importing = i.kind === "goods" && i.goodsTrade === "import";

    if (!importing) {
      if (i.supplierIn === "IN") {
        if (c.needState(i.supplierState, "the State of your registration (the GSTIN on this invoice)")) {
          var sg = gstinState(i.supplierGstin);
          if (sg.error) c.err("Your GSTIN: " + sg.error);
          else if (sg.code && sg.code !== i.supplierState) c.err("Your GSTIN belongs to " + stateName(sg.code) + " but you chose " + stateName(i.supplierState) + ". The supplier's location is the registered place the supply is made from: fix one of them.");
          if (sg.note) c.note(sg.note);
        }
      } else if (i.supplierIn === OUT) {
        if (i.kind === "goods") c.err("A supplier outside India selling goods that are already in India is not handled. For goods brought into India choose “Imported into India”.");
        if (i.supplierSez) c.err("An SEZ unit or developer is in India: say the supplier is in India.");
      } else c.err("Say whether the supplier is located in India or outside India.");
    }

    if (i.recipientIn === "IN") {
      if (i.recipientRegistered === "yes") {
        if (c.needState(i.recipientState, "the State of the recipient's GSTIN that receives this supply")) {
          var rg = gstinState(i.recipientGstin);
          if (rg.error) c.err("Recipient's GSTIN: " + rg.error);
          else if (rg.code && rg.code !== i.recipientState) c.err("The recipient's GSTIN belongs to " + stateName(rg.code) + " but you chose " + stateName(i.recipientState) + ": fix one of them.");
          if (rg.note) c.note(rg.note);
        }
      } else if (i.recipientRegistered === "no") {
        // "No address on record" must be chosen (NONE); a blank is an unanswered question, never a default.
        if (i.recipientState !== NO_ADDRESS && !isState(i.recipientState)) c.err("Choose the State of the recipient's address, or “No address on record”.");
        if (i.recipientSez) c.err("An SEZ unit or developer is registered: answer that the recipient is registered.");
      } else c.err("Say whether the recipient is registered for GST.");
    } else if (i.recipientIn === OUT) {
      i.recipientRegistered = "no";
      if (i.recipientSez) c.err("An SEZ unit or developer is in India: say the recipient is in India.");
    } else if (i.recipientIn === "UNKNOWN") {
      if (i.kind !== "services" || (i.service !== "general" && i.service !== "oidar")) c.err("“Location not known” is accepted only for a service of the default kind. For this supply, say where the recipient is.");
      i.recipientRegistered = "no";
    } else c.err("Say whether the recipient is located in India or outside India.");
    if (importing && i.recipientIn !== "IN") c.err("For goods imported into India the recipient (the importer) is in India.");

    if (out.errors.length) return out;

    if (onOrAfter(i.date, D_BILLS_2026)) c.warn("The CGST, IGST and UTGST Amendment Bills 2026 (introduced in the Lok Sabha on 21 December 2026) would change place-of-supply rules from about 1 April 2027 if passed. This result uses the law as read on " + LAW_READ_ON + ".");
    else if (i.date > LAW_READ_ON) c.warn("The date of supply is after " + LAW_READ_ON + ", the day these rules were read. Check for later changes.");

    var r;
    if (i.kind === "goods") r = goodsRule(i, c);
    else {
      var cat = SERVICE_BY_KEY[i.service];
      if (!cat) { c.err("Choose what kind of service this is."); return out; }
      var abroad = i.supplierIn === OUT || i.recipientIn === OUT;
      if (i.recipientIn === "UNKNOWN" && i.supplierIn === "IN") {
        if (i.service === "oidar") { c.err("Section 13(12) has no fallback for an unknown recipient location. Decide where the recipient is using its Explanation (any two of seven conditions)."); return out; }
        c.note("If the recipient is in fact outside India, s. 13(2), proviso, gives the same answer: the location of the supplier.");
        r = at(i.supplierState, "12(2)(b)(ii)", "recipient's address not on record: the location of the supplier");
      } else if (abroad || i.recipientIn === "UNKNOWN") r = serviceAcrossBorder(i, c, cat);
      else r = serviceInIndia(i, c, cat);
    }
    if (!r || out.errors.length) return out;

    out.pos = r.pos;
    out.posLabel = r.pos === "SPLIT" ? "Split between States" : stateName(r.pos);
    out.place = { section: "IGST Act s. " + r.section, why: r.why };
    out.tax = taxType(i, r, c);
    if (out.tax.section) out.tax.section = "IGST Act s. " + out.tax.section;

    if (i.recipientRegistered === "yes" && isState(r.pos) && r.pos !== i.recipientState) {
      c.warn("The place of supply (" + stateName(r.pos) + ") is not the State of the recipient's GSTIN (" + stateName(i.recipientState) + "). The recipient's GSTR-2B may show this credit as not available to that GSTIN. Confirm the invoice is addressed to the right registration before issuing it.");
    }
    out.ok = true;
    return out;
  }

  // The answers that decided the result, in words, for the invoice file.
  function describeInput(i) {
    var NA = "not answered";
    function where(inOut, state, extra) {
      if (inOut === OUT) return "Outside India";
      if (inOut === "UNKNOWN") return "Location not known";
      if (inOut !== "IN") return NA;
      return extra(isState(state) ? stateName(state) : null);
    }
    var L = [];
    L.push(["Date of supply", i.date || NA]);
    L.push(["Supply of", { goods: "Goods", services: "Services" }[i.kind] || NA]);
    if (i.kind === "goods") L.push(["Goods", { domestic: "Stay in India", "import": "Imported into India", "export": "Exported from India" }[i.goodsTrade] || NA]);
    if (i.kind === "services") L.push(["Kind of service", SERVICE_BY_KEY[i.service] ? SERVICE_BY_KEY[i.service].label : NA]);
    if (!(i.kind === "goods" && i.goodsTrade === "import")) {
      L.push(["Supplier", where(i.supplierIn, i.supplierState, function (s) { return (s || "in India, State " + NA) + (i.supplierSez ? ", SEZ unit or developer" : ""); })]);
    }
    L.push(["Recipient", where(i.recipientIn, i.recipientState, function (s) {
      if (i.recipientRegistered === "yes") return "Registered, GSTIN in " + (s || "State " + NA) + (i.recipientSez ? ", SEZ unit or developer" : "");
      if (i.recipientRegistered === "no") return "Unregistered, address " + (s ? "in " + s : i.recipientState === NO_ADDRESS ? "not on record" : NA);
      return "In India, registration " + NA;
    })]);
    return L;
  }

  function recordText(res, ref) {
    var lines = [];
    lines.push("GST place of supply determination" + (ref ? " — " + ref : ""));
    describeInput(res.input).forEach(function (p) { lines.push(p[0] + ": " + p[1]); });
    if (!res.ok) {
      lines.push("NOT DETERMINED:");
      res.errors.forEach(function (e) { lines.push("  - " + e); });
    } else {
      lines.push("Place of supply: " + res.posLabel);
      lines.push("  Rule: " + res.place.section + " — " + res.place.why);
      lines.push("Tax to charge: " + res.tax.label);
      if (res.tax.section) lines.push("  Rule: " + res.tax.section + " — " + res.tax.why);
      else if (res.tax.why) lines.push("  " + res.tax.why);
      res.warnings.forEach(function (w) { lines.push("Warning: " + w); });
      res.notes.forEach(function (n) { lines.push("Note: " + n); });
    }
    lines.push("Rules as read from the IGST Act on " + LAW_READ_ON + ". Open MSME working note, not legal advice; check before filing.");
    return lines.join("\n");
  }

  var api = {
    LAW_READ_ON: LAW_READ_ON, MIN_DATE: MIN_DATE, D_2023: D_2023, D_INTERMEDIARY_GONE: D_INTERMEDIARY_GONE, D_BILLS_2026: D_BILLS_2026,
    STATES: STATES, SERVICES: SERVICES, TELECOM: TELECOM, OUT: OUT, NO_ADDRESS: NO_ADDRESS,
    stateName: stateName, gstinState: gstinState, validDate: validDate,
    decide: decide, describeInput: describeInput, recordText: recordText
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.POS = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
