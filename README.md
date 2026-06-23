# Multisig Wallet (M-of-N)

Decentralizovani multisignature novčanik na Ethereum mreži sa kompletnim full-stack rešenjem: Solidity smart contract, Hardhat okruženje za razvoj i testiranje, te React frontend povezan sa MetaMask-om.

Projekat demonstrira primenu kriptografije u praksi — svaka akcija vlasnika (predlog, odobrenje, izvršenje) zahteva **ECDSA digitalni potpis** preko MetaMask-a, dok sam ugovor na blockchainu garantuje da se sredstva ne mogu potrošiti bez **M od N** nezavisnih potvrda.

---

## Sadržaj

- [O projektu](#o-projektu)
- [Ključne funkcionalnosti](#ključne-funkcionalnosti)
- [Tehnologije](#tehnologije)
- [Arhitektura](#arhitektura)
- [Tok rada (M-of-N)](#tok-rada-m-of-n)
- [Bezbednost](#bezbednost)
- [Struktura projekta](#struktura-projekta)
- [Instalacija i pokretanje](#instalacija-i-pokretanje)
- [Testiranje](#testiranje)
- [Deploy na Sepolia](#deploy-na-sepolia)
- [Smart contract API](#smart-contract-api)
- [Autor](#autor)

---

## O projektu

Multisig (multisignature) novčanik rešava problem **jedne tačke neuspeha** kod običnih Ethereum novčanika. Umesto da jedan privatni ključ kontroliše sva sredstva, ovde je potrebna saglasnost više vlasnika pre bilo kakvog transfera.

Tipičan scenario: novčanik sa **3 vlasnika** i pragom **2 potpisa (2-of-3)**. Bilo koji vlasnik može predložiti transakciju, ali je za izvršenje potrebno da je odobre bar dvojica — niko sam ne može da raspolaze sredstvima.

Aplikacija je razvijena kao projektni zadatak iz predmeta **Kriptografija**, ali je dizajnirana kao samostalan portfolio projekat u domenu **Web3 / blockchain development**.

---

## Ključne funkcionalnosti

### Smart contract (`MultiSigWallet.sol`)

- **M-of-N multisig** — konfigurabilan broj vlasnika (N) i prag potpisa (M)
- **Predlaganje transakcija** — slanje ETH ili poziv proizvoljnog smart contract-a (`bytes data`)
- **Odobravanje i opoziv** — vlasnik može da potvrdi ili povuče svoj potpis pre izvršenja
- **Izvršenje** — automatski blokirano dok se ne dostigne prag M
- **Upravljanje vlasnicima** — dodavanje, uklanjanje i zamena vlasnika isključivo kroz multisig
- **Promena praga M** — takođe samo kroz kolektivnu odluku
- **Zaštita od reentrancy napada** — `ReentrancyGuard` iz OpenZeppelin biblioteke
- **Eventi** — potpuni audit trail na blockchainu (`SubmitTransaction`, `ConfirmTransaction`, `RevokeConfirmation`, `ExecuteTransaction`, `Deposit`)

### Frontend (React + Vite)

- Povezivanje sa **MetaMask** i automatska provera **Sepolia** mreže
- Prikaz stanja novčanika: balans, vlasnici, prag potpisa
- UI za predlaganje, odobravanje, opoziv i izvršenje transakcija
- Real-time osvežavanje stanja nakon svake blockchain transakcije
- Responsive tamna tema prilagođena Web3 estetici

### Testovi (Hardhat + Chai)

- Pokriveni scenariji: deploy, predlaganje, odobravanje, opoziv, izvršenje, promena vlasnika i praga
- Provera negativnih slučajeva (nevlasnik, duplo odobrenje, premalo potpisa, ponovno izvršenje)

---

## Tehnologije

| Sloj | Tehnologija |
|------|-------------|
| Smart contract | Solidity `^0.8.20` |
| Bezbednosne biblioteke | OpenZeppelin Contracts (`ReentrancyGuard`) |
| Razvojno okruženje | Hardhat |
| Testiranje | Hardhat Toolbox, Chai, Ethers.js v6 |
| Frontend | React 19, Vite 6 |
| Blockchain interakcija | Ethers.js v6, MetaMask (ECDSA potpisi) |
| Testna mreža | Ethereum Sepolia |
| Konfiguracija | dotenv |

---

## Arhitektura

```mermaid
flowchart LR
    subgraph Frontend
        UI[React UI]
        MM[MetaMask]
        UI <-->|ECDSA potpis| MM
    end

    subgraph Blockchain["Ethereum Sepolia"]
        MS[MultiSigWallet.sol]
    end

    UI -->|ethers.js RPC| MS
    MM -->|potpisane tx| MS
```

**Slojevi:**

1. **Presentation** — React aplikacija prikazuje stanje i šalje akcije korisniku
2. **Wallet** — MetaMask drži privatne ključeve i potpisuje transakcije (ključevi nikad ne napuštaju browser)
3. **Contract** — `MultiSigWallet` čuva sredstva i primenjuje M-of-N logiku na-chain

---

## Tok rada (M-of-N)

Primer sa **3 vlasnika** i pragom **M = 2**:

```
1. Vlasnik A predlaže transakciju  →  submitTransaction()
2. Vlasnik A odobrava              →  confirmTransaction()  [1/2]
3. Vlasnik B odobrava              →  confirmTransaction()  [2/2] ✓
4. Bilo koji vlasnik izvršava      →  executeTransaction()  → ETH se šalje
```

Alternativno, vlasnik može **opozvati** svoj potpis (`revokeConfirmation`) dok transakcija nije izvršena.

Administrativne promene (novi vlasnik, promena praga) rade se istim tokom — predlog upućen na **adresu samog ugovora** sa enkodiranim pozivom funkcije u `data` polju.

---

## Bezbednost

| Mera | Opis |
|------|------|
| **ECDSA potpisi** | Svaka akcija vlasnika zahteva kriptografski potpis privatnog ključa |
| **M-of-N prag** | Eliminacija single point of failure — potrebna koordinacija više strana |
| **ReentrancyGuard** | Sprečava reentrancy napad pri izvršenju eksternih poziva |
| **Modifieri pristupa** | `onlyOwner`, `notExecuted`, `notConfirmed` — stroga provera stanja |
| **Self-call za admin** | `addOwner`, `removeOwner`, `changeRequired` moguće samo kroz multisig |
| **Validacija konstruktora** | Jedinstveni vlasnici, M ≤ N, M > 0 |
| **Tajne van repoa** | `.env` fajlovi sa privatnim ključevima nisu u git-u |

---

## Struktura projekta

```
Projektvni_zadatak/
├── contracts/
│   └── MultiSigWallet.sol      # Glavni smart contract
├── scripts/
│   └── deploy.js               # Deploy skripta (lokalno / Sepolia)
├── test/
│   └── MultiSigWallet.test.js  # Unit i integracioni testovi
├── frontend/
│   ├── src/
│   │   ├── App.jsx             # Glavna UI komponenta
│   │   ├── web3.js             # MetaMask + učitavanje stanja
│   │   ├── contract.js         # ABI i konfiguracija mreže
│   │   └── index.css           # Stilovi
│   ├── .env.example
│   └── package.json
├── hardhat.config.js
├── .env.example
├── .gitignore
└── package.json
```

---

## Instalacija i pokretanje

### Preduslovi

- [Node.js](https://nodejs.org/) (v18+)
- [MetaMask](https://metamask.io/) browser ekstenzija
- Sepolia ETH za testiranje ([faucet](https://sepoliafaucet.com/))

### 1. Kloniranje i instalacija

```bash
git clone git@github.com:TVOJ_USERNAME/IME_REPA.git
cd IME_REPA

npm install
cd frontend && npm install && cd ..
```

### 2. Konfiguracija okruženja

```bash
cp .env.example .env
cp frontend/.env.example frontend/.env
```

U `.env` (root):

```env
SEPOLIA_RPC_URL=https://sepolia.infura.io/v3/TVOJ_INFURA_KLJUC
PRIVATE_KEY=tvoj_privatni_kljuc_bez_0x
OWNER_ADDRESSES=0xAdresa1,0xAdresa2,0xAdresa3
REQUIRED_CONFIRMATIONS=2
```

U `frontend/.env` (nakon deploy-a):

```env
VITE_MULTISIG_ADDRESS=0xAdresaDeployovanogUgovora
VITE_CHAIN_ID=11155111
```

### 3. Kompajliranje i lokalni deploy

```bash
npm run compile
npm run deploy:local
```

### 4. Pokretanje frontend-a

```bash
cd frontend
npm run dev
```

Otvori `http://localhost:5173`, poveži MetaMask i testiraj sa nalozima definisanim pri deploy-u.

---

## Testiranje

Pokreni kompletan test suite:

```bash
npm test
```

Testovi pokrivaju:

- Validan i nevalidan deploy
- Predlaganje transakcija (vlasnik / nevlasnik)
- Odobravanje, duplo odobravanje, opoziv
- Izvršenje sa dovoljno / nedovoljno potpisa
- Sprečavanje ponovnog izvršenja
- Promena praga i dodavanje vlasnika kroz multisig
- `getConfirmations` povratna vrednost

---

## Deploy na Sepolia

```bash
npm run deploy:sepolia
```

Skripta ispisuje adresu ugovora — kopiraj je u `frontend/.env`:

```
VITE_MULTISIG_ADDRESS=0x...
```

Pošalji Sepolia ETH na adresu novčanika pre testiranja transakcija.

---

## Smart contract API

### Javne funkcije

| Funkcija | Opis |
|----------|------|
| `submitTransaction(to, value, data)` | Predlog nove transakcije |
| `confirmTransaction(txId)` | Odobravanje predloga |
| `revokeConfirmation(txId)` | Opoziv sopstvenog odobrenja |
| `executeTransaction(txId)` | Izvršenje kada je dostignut prag M |
| `getOwners()` | Lista adresa vlasnika |
| `getTransactionCount()` | Ukupan broj predloga |
| `getTransaction(txId)` | Detalji jedne transakcije |
| `getConfirmations(txId)` | Ko je odobrio dati predlog |

### Admin funkcije (samo kroz multisig)

| Funkcija | Opis |
|----------|------|
| `addOwner(address)` | Dodavanje novog vlasnika |
| `removeOwner(address)` | Uklanjanje vlasnika |
| `replaceOwner(old, new)` | Zamena vlasnika |
| `changeRequired(uint256)` | Promena praga M |

### Eventi

- `Deposit` — primljen ETH na novčanik
- `SubmitTransaction` — novi predlog
- `ConfirmTransaction` / `RevokeConfirmation` — promena broja potpisa
- `ExecuteTransaction` — uspešno izvršen predlog

---


## Licenca

MIT
