import React from 'react';

// The Aski app icon (same artwork as app/icon.svg), drawn inline so it can sit
// next to text at any size without another image request.
export const AskiMark = ({ className = 'h-8 w-8' }: { className?: string }) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 512 512"
    className={className}
    aria-hidden="true"
    focusable="false"
  >
    <rect width="512" height="512" rx="112.6" fill="#7C5CFF" />
    <g transform="translate(127.58,102.40) scale(1.6787)">
      <circle cx="38" cy="28" r="28" fill="#FFFFFF" />
      <path d="M0,183V105A36,36 0 0 1 36,69H76V107H48A10,10 0 0 0 38,117V183Z" fill="#FFFFFF" />
      <circle cx="114" cy="69" r="25" fill="#C2B3FF" />
      <path
        d="M76,107H117A36,36 0 0 1 153,143V183H115V155A10,10 0 0 0 105,145H76Z"
        fill="#C2B3FF"
      />
    </g>
  </svg>
);
