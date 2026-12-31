/** A wardrobe as on a workshop drawing, with its sizes in mm. Only a decoration. */
export function WelcomeDrawing() {
  return (
    <div className="welcome__drawing" aria-hidden="true">
      <svg viewBox="0 0 480 520">
        <g className="welcome__lines">
          <path d="M96 64h288v384H96zM192 64v384M288 64v384M96 120h288" />
          <path className="welcome__fill" d="M96 120h96v328H96z" />
          <path d="M288 184h96M288 248h96M192 312h96M192 356h96M192 400h96M206 144h68" />
          <path d="M182 264v44M230 334h20M230 378h20M230 424h20" strokeWidth="4" />
          <path d="M96 448v14h288v-14" />
        </g>
        <g className="welcome__sizes">
          <path d="M96 32v18M384 32v18M96 41h108M276 41h108M418 64h18M418 448h18M427 64v170M427 278v170" />
          <text x="240" y="46" textAnchor="middle">1800</text>
          <text x="427" y="261" textAnchor="middle">2400</text>
          <text x="144" y="96" textAnchor="middle">600</text>
          <text x="240" y="96" textAnchor="middle">600</text>
          <text x="336" y="96" textAnchor="middle">600</text>
        </g>
      </svg>
    </div>
  );
}
