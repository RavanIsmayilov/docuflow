import { useVisibleRows } from "./useVisibleRows";

export function TextTable({ rows }: { rows: string[][] }) {
  const [header = [], ...body] = rows;
  const { visible, more } = useVisibleRows(body);
  return (
    <div>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-base">
          <thead>
            <tr>
              {header.map((cell, index) => (
                <th key={index} scope="col" className="border-b-2 border-ink py-2 pr-6 font-semibold whitespace-nowrap">
                  {cell}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {visible.map((row, rowIndex) => (
              <tr key={rowIndex}>
                {row.map((cell, index) => (
                  <td key={index} className="border-b border-line py-2 pr-6 align-top tabular-nums">
                    {cell}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {more}
    </div>
  );
}
