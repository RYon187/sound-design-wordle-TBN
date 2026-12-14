import type { CSSProperties } from 'react';

interface WigglyTextProps {
  text: string,
  offset: number
}

function FormatWigglyChars(char: string, index: number) {
  const indexObj = { '--i': index };

  return (
    <span
      key={`${char}-${index}`}
      style={indexObj as CSSProperties}
      className={char === " " ? "space" : ""}
    >
      {char}
    </span>
  );
}

export function WigglyText({ text, offset }: WigglyTextProps) {
  return (
    <h1 className="wiggly-container">
      {text.split("").map((char, index) => (
        FormatWigglyChars(char, index + offset)
      ))}
    </h1>
  );
}
