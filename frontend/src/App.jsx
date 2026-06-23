import { useCallback, useEffect, useState } from "react";
import { formatEther, parseEther } from "ethers";
import { CONTRACT_ADDRESS } from "./contract";
import { connectWallet, loadWalletState } from "./web3";

function formatTimestamp(ts) {
  if (!ts) return "—";
  return new Date(ts * 1000).toLocaleString("sr-RS");
}

function shortAddress(addr) {
  return `${addr.slice(0, 6)}...${addr.slice(-4)}`;
}

export default function App() {
  const [account, setAccount] = useState("");
  const [contract, setContract] = useState(null);
  const [provider, setProvider] = useState(null);
  const [walletState, setWalletState] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const [recipient, setRecipient] = useState("");
  const [amount, setAmount] = useState("");
  const [data, setData] = useState("0x");

  const refresh = useCallback(async (activeContract, activeProvider) => {
    if (!activeContract || !activeProvider) return;
    const state = await loadWalletState(activeContract, activeProvider);
    setWalletState(state);
  }, []);

  const handleConnect = async () => {
    setError("");
    setMessage("");
    setLoading(true);
    try {
      const { provider: p, address, contract: c } = await connectWallet();
      setProvider(p);
      setAccount(address);
      setContract(c);
      await refresh(c, p);
      setMessage("MetaMask povezan na Sepolia mrežu.");
    } catch (err) {
      setError(err.message || "Greška pri povezivanju.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!window.ethereum) return;

    const onAccountsChanged = () => {
      setAccount("");
      setContract(null);
      setProvider(null);
      setWalletState(null);
    };

    window.ethereum.on("accountsChanged", onAccountsChanged);
    window.ethereum.on("chainChanged", () => window.location.reload());

    return () => {
      window.ethereum.removeListener("accountsChanged", onAccountsChanged);
    };
  }, []);

  const runTx = async (label, fn) => {
    setError("");
    setMessage("");
    setLoading(true);
    try {
      const tx = await fn();
      setMessage(`${label} — čekanje potvrde...`);
      await tx.wait();
      setMessage(`${label} uspešno.`);
      await refresh(contract, provider);
    } catch (err) {
      setError(err.shortMessage || err.message || "Transakcija neuspešna.");
    } finally {
      setLoading(false);
    }
  };

  const handlePropose = () =>
    runTx("Predlog transakcije", () =>
      contract.submitTransaction(recipient, parseEther(amount || "0"), data || "0x")
    );

  const handleConfirm = (txId) =>
    runTx(`Odobrenje #${txId}`, () => contract.confirmTransaction(txId));

  const handleRevoke = (txId) =>
    runTx(`Opoziv odobrenja #${txId}`, () => contract.revokeConfirmation(txId));

  const handleExecute = (txId) =>
    runTx(`Izvršenje #${txId}`, () => contract.executeTransaction(txId));

  const isOwner = walletState?.owners.some(
    (o) => o.toLowerCase() === account.toLowerCase()
  );

  return (
    <div>
      <div className="header">
        <div>
          <h1>Multisig novčanik (M-of-N)</h1>
          <p className="muted">
            Sepolia testna mreža · ECDSA autorizacija preko MetaMask-a
          </p>
        </div>
        <button onClick={handleConnect} disabled={loading}>
          {account ? `Povezan: ${shortAddress(account)}` : "Poveži MetaMask"}
        </button>
      </div>

      {!CONTRACT_ADDRESS && (
        <div className="error">
          Postavite adresu ugovora u <code>frontend/.env</code> kao{" "}
          <code>VITE_MULTISIG_ADDRESS</code> nakon deploy-a na Sepolia.
        </div>
      )}

      {error && <div className="error">{error}</div>}
      {message && <div className="success-msg">{message}</div>}

      {walletState && (
        <div className="grid grid-2">
          <div className="card">
            <h2>Stanje novčanika</h2>
            <p>
              Adresa: <span className="mono">{CONTRACT_ADDRESS}</span>
            </p>
            <p>
              Balans: <strong>{walletState.balance} ETH</strong>
            </p>
            <p>
              Prag potpisa:{" "}
              <strong>
                {walletState.required} od {walletState.owners.length}
              </strong>
            </p>
            <p>
              Vaš status:{" "}
              {isOwner ? (
                <span className="badge ok">Ovlašćeni vlasnik</span>
              ) : (
                <span className="badge">Niste vlasnik</span>
              )}
            </p>
          </div>

          <div className="card">
            <h2>Vlasnici</h2>
            <ul className="owner-list">
              {walletState.owners.map((owner) => (
                <li key={owner} className="mono">
                  {owner}
                  {owner.toLowerCase() === account.toLowerCase() && " (vi)"}
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {isOwner && (
        <div className="card">
          <h2>Predloži transakciju</h2>
          <div className="grid grid-2">
            <div>
              <label htmlFor="recipient">Primalac (adresa)</label>
              <input
                id="recipient"
                value={recipient}
                onChange={(e) => setRecipient(e.target.value)}
                placeholder="0x..."
              />
            </div>
            <div>
              <label htmlFor="amount">Iznos (ETH)</label>
              <input
                id="amount"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0.1"
              />
            </div>
          </div>
          <div style={{ marginTop: "1rem" }}>
            <label htmlFor="data">Podaci (hex, opciono)</label>
            <textarea
              id="data"
              value={data}
              onChange={(e) => setData(e.target.value)}
              placeholder="0x"
            />
          </div>
          <div className="actions">
            <button
              onClick={handlePropose}
              disabled={loading || !recipient || !amount}
            >
              Predloži
            </button>
          </div>
        </div>
      )}

      {walletState && (
        <div className="card">
          <h2>Predložene transakcije</h2>
          {walletState.transactions.length === 0 && (
            <p className="muted">Nema predloga.</p>
          )}
          {walletState.transactions.map((tx) => {
            const confirmedByMe = tx.confirmations.some(
              (a) => a.toLowerCase() === account.toLowerCase()
            );
            const canExecute =
              isOwner &&
              !tx.executed &&
              tx.numConfirmations >= walletState.required;

            return (
              <div key={tx.id} className="card" style={{ marginTop: "0.75rem" }}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: "1rem", flexWrap: "wrap" }}>
                  <h3>Transakcija #{tx.id}</h3>
                  <span
                    className={`badge ${tx.executed ? "done" : "pending"}`}
                  >
                    {tx.executed ? "Izvršena" : "Na čekanju"}
                  </span>
                </div>

                <div className="tx-meta">
                  <div>
                    Primalac: <span className="mono">{tx.to}</span>
                  </div>
                  <div>Iznos: {formatEther(tx.value)} ETH</div>
                  <div>
                    Potpisi: {tx.numConfirmations} / {walletState.required}
                  </div>
                  <div>Predloženo: {formatTimestamp(tx.proposedAt)}</div>
                  {tx.executed && (
                    <div>Izvršeno: {formatTimestamp(tx.executedAt)}</div>
                  )}
                  <div>
                    Odobrili:{" "}
                    {tx.confirmations.length > 0
                      ? tx.confirmations.map(shortAddress).join(", ")
                      : "—"}
                  </div>
                </div>

                {isOwner && !tx.executed && (
                  <div className="actions">
                    {!confirmedByMe && (
                      <button
                        className="success"
                        onClick={() => handleConfirm(tx.id)}
                        disabled={loading}
                      >
                        Odobri
                      </button>
                    )}
                    {confirmedByMe && (
                      <button
                        className="secondary"
                        onClick={() => handleRevoke(tx.id)}
                        disabled={loading}
                      >
                        Opozovi odobrenje
                      </button>
                    )}
                    {canExecute && (
                      <button
                        onClick={() => handleExecute(tx.id)}
                        disabled={loading}
                      >
                        Izvrši
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
