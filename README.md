# GST place of supply: IGST or CGST + SGST?

A short wizard that finds the **place of supply** of one Indian GST supply under the
**IGST Act 2017, sections 10 to 13**, then says whether to charge **IGST** or
**CGST + SGST** (or **CGST + UTGST**) under sections 7 and 8, with the section that decides it,
ready to copy, print or save for the invoice file.

Part of [Open MSME](https://sreenivas-sadhu-prabhakara.github.io/openmsme/), open-source software
for micro and small businesses in India and the Philippines.

## What it does

You answer: the date of supply; goods or services; where you are registered (the GSTIN on the
invoice); where the recipient is, and whether it is registered; then how goods are delivered
(moved, bill-to-ship-to, not moved, installed, on board, imported, exported) or what kind of service
it is (18 kinds, from the default rule to immovable property, events, transport, telecom, banking,
intermediaries and OIDAR) and the one location that kind of service turns on.

The tool returns:

- the **place of supply** (a State or Union territory with its GST code, "Outside India", or
  "Split between States" where the Act splits the value) and the clause that puts it there;
- the **tax to charge** and the clause of s. 7 or s. 8 that makes the supply inter-State or intra-State;
- warnings where a common shortcut would mislead (SEZ in your own State, a foreign client served in
  India, a buyer's GSTIN in another State, a billing State that is not the delivery State);
- a plain-text note for the invoice file. Notes can be saved in this browser and downloaded as a
  `.txt` file.

It refuses to answer, and lists what is missing, when an answer it needs is not given or two answers
contradict each other (for example a GSTIN whose first two digits are another State's code). For an
unregistered recipient, "No address on record" is a choice you must make; an untouched address list is
an unanswered question.

## Who it's for

Freelancers, service firms and traders who invoice across State lines, and anyone handling
bill-to-ship-to orders, events, transport or foreign clients.

## The named rules it implements

Section texts were read on the CBIC tax repository on **29 December 2026**
(`taxinformation.cbic.gov.in/content/html/tax_repository/gst/acts/2017_IGST_Act/active/…`), except
where another source is named.

| Rule | What the tool does with it | In force | Source (read 29 Dec 2026) |
|---|---|---|---|
| IGST Act s. 7(1)–(5) | Inter-State: supplier and place of supply in different States/UTs; imports; supplier in India with place of supply abroad; to or by an SEZ unit or developer; residual 7(5)(c) | 1 Jul 2017 | [s. 7](https://taxinformation.cbic.gov.in/content/html/tax_repository/gst/acts/2017_IGST_Act/active/chapteriv/section7_v1.00.html) |
| IGST Act s. 8(1), 8(2) and provisos | Intra-State: same State or UT; SEZ supplies excluded | 1 Jul 2017 | [s. 8](https://taxinformation.cbic.gov.in/content/html/tax_repository/gst/acts/2017_IGST_Act/active/chapteriv/section8_v1.00.html) |
| IGST Act s. 10(1)(a)–(e) | Goods within India: movement ends; bill-to-ship-to at the third person's principal place of business; not moved; installed; on board | 1 Jul 2017 | [s. 10](https://taxinformation.cbic.gov.in/content/html/tax_repository/gst/acts/2017_IGST_Act/active/chapterv/section10_v1.00.html) |
| IGST Act s. 10(1)(ca), inserted by the IGST (Amendment) Act 2023 (No. 31 of 2023), s. 4 | Goods to an unregistered person: the address on the invoice, else the supplier's location. Overrides (a) and (c) only | **1 Oct 2023** (Notification 02/2023-Integrated Tax, as cited in Circular 209) | [Act No. 31 of 2023](https://prsindia.org/files/bills_acts/bills_parliament/2023/The%20Integrated%20Goods%20and%20Services%20Tax%20(Amendment)%20Act,%202023.pdf); [Circular 209/3/2024-GST](https://gstcouncil.gov.in/sites/default/files/2024-09/circular-no-209-03-2024.pdf) |
| CBIC Circular 209/3/2024-GST, 26 June 2024 | Where the invoice shows a billing and a delivery address, (ca) uses the delivery address. The tool warns when the two States differ | 26 Jun 2024 (clarification) | [Circular 209](https://gstcouncil.gov.in/sites/default/files/2024-09/circular-no-209-03-2024.pdf) |
| IGST Act s. 11 | Imported goods: the importer's location; exported goods: outside India | 1 Jul 2017 | [s. 11](https://taxinformation.cbic.gov.in/content/html/tax_repository/gst/acts/2017_IGST_Act/active/chapterv/section11_v1.00.html) |
| IGST Act s. 12(2)–(14) | Services with both parties in India: every sub-section, including the provisos and Explanations (split cases are reported as splits) | 1 Jul 2017 | [s. 12](https://taxinformation.cbic.gov.in/content/html/tax_repository/gst/acts/2017_IGST_Act/active/chapterv/section12_v1.00.html) |
| Proviso to s. 12(8), omitted by the Finance Act 2023, s. 161 | Transport of goods to a place outside India: destination — applied only to supplies **before 1 Oct 2023** | omitted 1 Oct 2023 (Notification 28/2023-CT) | [Finance Act 2023](https://www.gstcouncil.gov.in/sites/default/files/2024-04/finance_act_of_2023.pdf) |
| IGST Act s. 13(2)–(12) | Services where either party is outside India: every sub-section except 13(13) (a power to notify) | 1 Jul 2017 | [s. 13](https://taxinformation.cbic.gov.in/content/html/tax_repository/gst/acts/2017_IGST_Act/active/chapterv/section13_v1.00.html) |
| s. 13(9), omitted by the Finance Act 2023, s. 162 | Transport of goods other than mail/courier: destination — only **before 1 Oct 2023**; after, s. 13(2) | omitted 1 Oct 2023 | as above |
| s. 13(8)(b), omitted by the Finance Act 2026, s. 157 | Intermediary services at the supplier's location — only **before 30 Mar 2026**; after, s. 13(2), the recipient's location | omitted 30 Mar 2026 | [s. 13 footnote 3](https://taxinformation.cbic.gov.in/content/html/tax_repository/gst/acts/2017_IGST_Act/active/chapterv/section13_v1.00.html); [Grant Thornton](https://www.grantthornton.in/en/insights/articles/gst-on-intermediary-services/) |
| IGST Act s. 2(16) as substituted by the Finance Act 2023, s. 160 | "Non-taxable online recipient" = any unregistered person; used only in the note on who pays IGST on OIDAR (s. 14) | 1 Oct 2023 (Notification 28/2023-CT brings ss. 137–162, except 149–154, into force that day) | [Finance Act 2023](https://www.gstcouncil.gov.in/sites/default/files/2024-04/finance_act_of_2023.pdf); [Notification 28/2023-CT](https://www.gstcouncil.gov.in/sites/default/files/2024-05/gst-ct-28-2023.pdf) |
| IGST Act s. 5(1) proviso, s. 5(3), s. 14, s. 16, s. 2(6) | Named in notes only (IGST on imports collected by Customs; reverse charge; OIDAR supplier pays; zero-rating; export of services). The tool does **not** test them | — | 2020 consolidated text on CBIC |
| UTGST Act 2017 s. 2(8) | CGST + UTGST only in Andaman and Nicobar Islands, Lakshadweep, Dadra and Nagar Haveli and Daman and Diu, Ladakh, Chandigarh (each a separate UT); Delhi, Puducherry and Jammu and Kashmir take SGST | clauses (iii)–(iv) substituted by the Finance Act 2020 (27 Mar 2020); commencement date not checked | [UTGST Act, CBIC 2020 text](https://taxinformation.cbic.gov.in/content/html/tax_repository/gst/acts/2017_ut_gst_act/documents/Union_Territory_Goods_And_Services_Tax_Act,_2017_27-March-2020.html) |
| GST State codes | 36 States/UTs; codes 25 and 28 handled as legacy prefixes; 97 and 99 refused | — | Matches the secondary list in the [Zoho Books GST state-code page](https://www.zoho.com/in/books/kb/gst/valid-state-codes-list.html); **not checked against the GST portal itself** |

Watch items, shown in the tool and not applied:

- The **CGST, IGST and UTGST Amendment Bills 2026**, introduced in the Lok Sabha on 21 December 2026,
  are not law. For a date of supply from 1 April 2027 the tool warns that they may have changed the
  rules ([PRS bill track](https://prsindia.org/billtrack/the-central-goods-and-services-tax-amendment-bill-2026)).
- The GST Council has proposed removing **s. 13(3)(a)** (work on goods of overseas clients). It is
  still law; the tool warns when it applies it.

Two things found while reading the CBIC pages: the active **s. 12** page shows the whole of
sub-section (8) as omitted, but the Finance Act 2023, s. 161, omitted only its proviso; and the
**s. 10** page still says clause (ca) is "yet to be notified", while Circular 209 states it came into
force on 1 October 2023. The tool follows the Finance Act and the Circular.

## Install and run

A static page with no build step, no dependencies and no network calls:

```sh
python3 -m http.server 8137
```

then open <http://localhost:8137/>. Tests (Node 20 or later):

```sh
node --test
```

The rules live in `assets/pos.js` (pure functions, no DOM); `assets/app.js` is the form.

## Scope and accuracy

- It handles supplies with a date of supply **from 26 January 2020** (after the merger of Dadra and
  Nagar Haveli with Daman and Diu); earlier dates are refused.
- It does **not** compute tax amounts or rates, or check HSN/SAC codes.
- It does **not** split a value between States when the Act requires a split (s. 12(3), 12(7),
  12(11) and 13(7) Explanations, s. 12(14)); it says a split is needed and gives no single answer.
  For an event in several States sold to a **registered** recipient it applies s. 12(7)(i) and warns
  that the Explanation may still require a split.
- It does **not** test the export-of-services conditions (s. 2(6)), zero-rating (s. 16), who pays
  under reverse charge, or the GSTIN check digit (only the two-digit State prefix).
- It does **not** cover territorial waters (s. 9), tourists (s. 15), high-sea sales, bonded
  warehouses, merchant trade, a supplier abroad selling goods already in India, or "Other Territory".
- The **location of the supplier** is taken as the State of the GSTIN that issues the invoice. Where
  you supply from a fixed establishment elsewhere (s. 2(15)), choose that State.
- The warning that a recipient's **GSTR-2B may show credit as not available** when the place of supply
  differs from the recipient's GSTIN State is a practical caution, **not a cited rule**.
- Where both supplier and recipient are outside India but the place of supply is in India, the tool
  reads it as inter-State under s. 7(5)(c) and says to check with an adviser.
- "Today" is taken when you press *Use today's date*; the date is never prefilled.
- **Saved notes** stay in this browser's `localStorage` on this device. Anyone who uses this browser
  profile can read them. They do not sync to other devices. A damaged store is reported and never
  overwritten. Notes hold no GSTIN, only the States, the answers and your reference; the download is
  named `place-of-supply-notes.txt`.

A working aid for the invoice file, not legal advice. Check the current Act before relying on a result.

MIT licensed.
