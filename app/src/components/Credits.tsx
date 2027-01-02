/** Where the research comes from, and what the app is built with. Opened with #credits. */
import { ENGINE_LIBRARIES, FONTS, LIBRARIES, MIT_TEXT, RESEARCH, type Work } from '../model/credits';

function Out({ url, children }: { url: string; children: string }) {
  return (
    <a href={url} target="_blank" rel="noreferrer">
      {children}
    </a>
  );
}

function Works({ works }: { works: Work[] }) {
  return (
    <ul>
      {works.map((w) => (
        <li key={w.name}>
          <Out url={w.url}>{w.name}</Out>: {w.license}
          {w.copyright && <span className="credits-note">{w.copyright}</span>}
        </li>
      ))}
    </ul>
  );
}

const COPYRIGHTS = [...new Set([...LIBRARIES, ...ENGINE_LIBRARIES].flatMap((w) => w.copyright ?? []))];

export function Credits({ onBack }: { onBack: () => void }) {
  return (
    <main className="credits">
      <div className="credits-body">
        <button type="button" className="btn btn-quiet" onClick={onBack} autoFocus>
          Back to the app
        </button>
        <h1>Credits</h1>
        <p>Ultimate Playbook is not affiliated with USA Ultimate.</p>

        <h2>Research</h2>
        {RESEARCH.map((group) => (
          <section key={group.about}>
            <h3>{group.about}</h3>
            {group.note && <p className="hint">{group.note}</p>}
            <ul>
              {group.sources.map((s) => (
                <li key={s.url}>
                  <Out url={s.url}>{s.title}</Out>
                </li>
              ))}
            </ul>
          </section>
        ))}

        <h2>Open-source libraries</h2>
        <h3>In the app</h3>
        <Works works={LIBRARIES} />
        <h3>In the play engine</h3>
        <Works works={ENGINE_LIBRARIES} />

        <h2>Fonts</h2>
        <p className="hint">Loaded from Google Fonts.</p>
        <Works works={FONTS} />

        <details>
          <summary>Full license text (MIT)</summary>
          {COPYRIGHTS.map((line) => (
            <p key={line}>{line}</p>
          ))}
          <p className="credits-license">{MIT_TEXT}</p>
        </details>
      </div>
    </main>
  );
}
