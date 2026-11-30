import { listTokens, listUsers } from "@/lib/synapse";
import { createInvite, revokeInvite, deactivate } from "./actions";

export const dynamic = "force-dynamic";

const fmt = (ms: number | null) =>
  ms ? new Date(ms).toLocaleDateString("sv-SE", { year: "numeric", month: "short", day: "numeric" }) : "–";

export default async function Page() {
  let error: string | null = null;
  let tokens: Awaited<ReturnType<typeof listTokens>> = [];
  let users: Awaited<ReturnType<typeof listUsers>>["users"] = [];

  try {
    [tokens, { users }] = await Promise.all([listTokens(), listUsers()]);
  } catch (e) {
    error = e instanceof Error ? e.message : "Okänt fel";
  }

  const domain = (process.env.SYNAPSE_URL ?? "").replace(/^https?:\/\//, "").replace(/\/$/, "");

  return (
    <main>
      <header>
        <h1>Royal Ottoman Society</h1>
        <p className="muted">Admin · {domain || "server saknas"}</p>
      </header>

      {error && <div className="error">Kunde inte nå servern: {error}</div>}

      <section>
        <h2>Bjud in medlemmar</h2>
        <form action={createInvite} className="row">
          <label>
            Antal användningar
            <input name="uses" type="number" min={1} max={50} defaultValue={1} />
          </label>
          <label>
            Giltig (dagar)
            <input name="days" type="number" min={1} max={90} defaultValue={7} />
          </label>
          <button type="submit">Skapa inbjudningskod</button>
        </form>

        <table>
          <thead>
            <tr>
              <th>Kod</th>
              <th>Använd</th>
              <th>Går ut</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {tokens.length === 0 && (
              <tr>
                <td colSpan={4} className="muted">Inga aktiva koder</td>
              </tr>
            )}
            {tokens.map((t) => (
              <tr key={t.token}>
                <td><code>{t.token}</code></td>
                <td>{t.completed} / {t.uses_allowed ?? "∞"}</td>
                <td>{fmt(t.expiry_time)}</td>
                <td>
                  <form action={revokeInvite}>
                    <input type="hidden" name="token" value={t.token} />
                    <button className="ghost">Ta bort</button>
                  </form>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section>
        <h2>Medlemmar ({users.filter((u) => !u.deactivated).length})</h2>
        <table>
          <thead>
            <tr>
              <th>Användare</th>
              <th>Namn</th>
              <th>Gick med</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.name} className={u.deactivated ? "dim" : ""}>
                <td>
                  <code>{u.name}</code> {u.admin && <span className="badge">admin</span>}
                </td>
                <td>{u.displayname ?? "–"}</td>
                <td>{fmt(u.creation_ts)}</td>
                <td>
                  {u.deactivated ? (
                    <span className="muted">Spärrad</span>
                  ) : (
                    !u.admin && (
                      <form action={deactivate}>
                        <input type="hidden" name="userId" value={u.name} />
                        <button className="danger">Spärra</button>
                      </form>
                    )
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </main>
  );
}
