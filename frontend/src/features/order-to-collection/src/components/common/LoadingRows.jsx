import React from 'react';

export default function LoadingRows({ columns }) {
  return Array.from({ length: 5 }, (_, row) => (
    <tr className="loading-row" key={row}>
      {Array.from({ length: columns }, (_, column) => (
        <td key={column}>
          {row === 0 && column === 0 && <span className="sr-only" role="status">Loading records</span>}
          <span className="loading-block" aria-hidden="true" />
        </td>
      ))}
    </tr>
  ));
}
