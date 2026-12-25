import type { Extension } from "@/api/types";
import { AGREEMENT_VERSIONS } from "./agreement";

export interface FixtureFile {
  filename: string;
  extension: Extension;
  tags: string[];
  daysAgo: number;
  versions: string[];
  size: number;
  pages?: number;
  sheets?: number;
}

const table = (rows: string[][]) => rows.map((row) => row.join("\t")).join("\n");

export const FIXTURES: FixtureFile[] = [
  {
    filename: "warehouse-scan-0412.pdf",
    extension: "pdf",
    tags: ["warehouse"],
    daysAgo: 34,
    size: 2_411_008,
    versions: [""],
  },
  {
    filename: "carriers.csv",
    extension: "csv",
    tags: ["alder", "freight"],
    daysAgo: 30,
    size: 412,
    versions: [
      table([
        ["Carrier", "Country", "Contact", "Trucks"],
        ["Alder Logistics", "Azerbaijan", "dispatch@alder.example", "42"],
        ["Kür Freight", "Azerbaijan", "ops@kur.example", "18"],
        ["Batumi Lines", "Georgia", "hello@batumi.example", "27"],
        ["Anatolia Cargo", "Türkiye", "desk@anatolia.example", "65"],
      ]),
    ],
  },
  {
    filename: "delivery-events.json",
    extension: "json",
    tags: ["freight"],
    daysAgo: 21,
    size: 618,
    versions: [
      [
        { shipment: "NW-2214", status: "delivered", city: "Tbilisi", at: "2026-11-28", hours_late: 0 },
        { shipment: "NW-2219", status: "delivered", city: "Istanbul", at: "2026-11-30", hours_late: 5 },
        { shipment: "NW-2225", status: "missed", city: "Batumi", at: "2026-12-02", hours_late: 26 },
      ]
        .map((event) => JSON.stringify(event))
        .join("\n"),
    ],
  },
  {
    filename: "yük-qaydaları.docx",
    extension: "docx",
    tags: ["warehouse"],
    daysAgo: 17,
    size: 19_840,
    versions: [
      [
        "Yük qaydaları",
        "Bu sənəd anbarda işləyən hər kəs üçün hazırlanıb və 2026-01-15 tarixindən qüvvədədir.",
        "Yük qəbul edilən kimi çəkisi yoxlanır və qaimə ilə tutuşdurulur.",
        "Zədələnmiş qutu ayrıca yerə qoyulur və bir saat ərzində növbə rəisinə bildirilir.",
        "Soyuducu tələb olan mallar gözləmə zonasında 20 dəqiqədən çox saxlanmır.",
        "Suallar üçün: anbar@northwind.example",
      ].join("\n"),
    ],
  },
  {
    filename: "q3-delivery-report.docx",
    extension: "docx",
    tags: ["freight", "report"],
    daysAgo: 12,
    size: 48_120,
    versions: [
      [
        "Q3 delivery report",
        "Summary. This report covers the third quarter and the results of the first months with Alder.",
        "Northwind sent 1,284 shipments, and 1,219 of them arrived inside the delivery window.",
        "The average delay for a late shipment fell from 19 hours to 11 hours.",
        "Freight cost was $318,400 for the quarter, which is $12,900 below the plan.",
        "Most of the late deliveries were on the Batumi lane, where the port closed for four days.",
      ].join("\n"),
    ],
  },
  {
    filename: "lane-rates.xlsx",
    extension: "xlsx",
    tags: ["alder", "freight"],
    daysAgo: 8,
    size: 11_264,
    sheets: 1,
    versions: [
      ["Rates 2025", table([["Lane", "Distance, km", "Rate", "Days"], ["Baku to Tbilisi", "560", "$640", "1"], ["Baku to Istanbul", "2,320", "$1,280", "4"], ["Baku to Batumi", "940", "$870", "2"]])].join("\n"),
      ["Rates 2026", table([["Lane", "Distance, km", "Rate", "Days"], ["Baku to Tbilisi", "560", "$675", "1"], ["Baku to Istanbul", "2,320", "$1,345", "4"], ["Baku to Batumi", "940", "$870", "2"], ["Baku to Aktau", "480", "$1,110", "3"]])].join("\n"),
    ],
  },
  {
    filename: "invoice-2041.pdf",
    extension: "pdf",
    tags: ["alder"],
    daysAgo: 4,
    size: 86_016,
    pages: 1,
    versions: [
      [
        "Invoice INV-2041",
        "From Alder Logistics to Northwind Traders, issued on 2026-12-01.",
        "Monthly service fee for November: $4,375.00",
        "Service credit for shipment NW-2225: -$218.75",
        "Total amount due: $4,156.25",
        "Payment is due by 2026-12-31. Questions: billing@alder.example",
      ].join("\n"),
    ],
  },
  {
    filename: "master-service-agreement.docx",
    extension: "docx",
    tags: ["alder", "contract"],
    daysAgo: 1,
    size: 36_927,
    versions: AGREEMENT_VERSIONS,
  },
];
