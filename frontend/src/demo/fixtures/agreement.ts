const PARTIES = "This agreement is made between Northwind Traders and Alder Logistics, each a party to this document.";
const PAYMENT = "3. Payment. Invoices are due within 30 days of receipt.";
const CONTACT = "Questions about this agreement go to legal@alder.example.";

export const AGREEMENT_VERSIONS = [
  [
    "Master Service Agreement",
    PARTIES,
    "1. Term. The agreement begins on 2026-02-01 and continues for 12 months.",
    "2. Fees. The client pays $45,000 for the year, billed quarterly.",
    PAYMENT,
    "4. Termination. Either party may end the agreement with 30 days of written notice.",
    CONTACT,
  ],
  [
    "Master Service Agreement",
    PARTIES,
    "1. Term. The agreement begins on 2026-02-01 and continues for 12 months.",
    "2. Fees. The client pays $48,000 for the year, billed monthly.",
    PAYMENT,
    "4. Termination. Either party may end the agreement with 30 days of written notice.",
    "5. Governing law. This agreement is governed by the law of Azerbaijan.",
    CONTACT,
  ],
  [
    "Master Service Agreement",
    PARTIES,
    "1. Term. The agreement begins on 2026-02-01 and continues for 24 months.",
    "2. Fees. The client pays $52,500 for the year, billed monthly.",
    PAYMENT,
    "4. Termination. Either party may end the agreement with 60 days of written notice.",
    "5. Service credits. Alder credits 5% of the monthly fee for each missed delivery window.",
    "6. Governing law. This agreement is governed by the law of Azerbaijan.",
    CONTACT,
  ],
].map((lines) => lines.join("\n"));
