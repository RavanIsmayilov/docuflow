import type { DiffLine } from "@/lib/diff";
import { DiffSegments } from "./DiffSegments";
import { toCells } from "./groupLines";

export function DiffTable({ lines }: { lines: DiffLine[] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-base">
        <tbody>
          {lines.map((line, rowIndex) => (
            <tr key={rowIndex}>
              {toCells(line).map((segments, index) => (
                <td key={index} className="border-b border-line py-2 pr-6 align-top tabular-nums">
                  <DiffSegments segments={segments} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
