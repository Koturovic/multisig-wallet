import { BrowserProvider, Contract, formatEther, parseEther } from "ethers";
import {
  CONTRACT_ADDRESS,
  MULTISIG_ABI,
  SEPOLIA_CHAIN_ID,
  SEPOLIA_CHAIN_ID_HEX,
} from "./contract";

export async function connectWallet() {
  if (!window.ethereum) {
    throw new Error("MetaMask nije instaliran.");
  }

  const provider = new BrowserProvider(window.ethereum);
  const network = await provider.getNetwork();

  if (network.chainId !== SEPOLIA_CHAIN_ID) {
    await window.ethereum.request({
      method: "wallet_switchEthereumChain",
      params: [{ chainId: SEPOLIA_CHAIN_ID_HEX }],
    });
  }

  await provider.send("eth_requestAccounts", []);
  const signer = await provider.getSigner();
  const address = await signer.getAddress();

  if (!CONTRACT_ADDRESS) {
    throw new Error("Postavite VITE_MULTISIG_ADDRESS u frontend/.env");
  }

  const contract = new Contract(CONTRACT_ADDRESS, MULTISIG_ABI, signer);

  return { provider, signer, address, contract };
}

export async function loadWalletState(contract, provider) {
  const [owners, required, txCount, balance] = await Promise.all([
    contract.getOwners(),
    contract.required(),
    contract.getTransactionCount(),
    provider.getBalance(CONTRACT_ADDRESS),
  ]);

  const transactions = [];
  for (let i = 0; i < Number(txCount); i++) {
    const txn = await contract.getTransaction(i);
    const confirmations = await contract.getConfirmations(i);
    transactions.push({
      id: i,
      to: txn.to,
      value: txn.value,
      data: txn.data,
      executed: txn.executed,
      numConfirmations: Number(txn.numConfirmations),
      proposedAt: Number(txn.proposedAt),
      executedAt: Number(txn.executedAt),
      confirmations,
    });
  }

  return {
    owners,
    required: Number(required),
    balance: formatEther(balance),
    transactions: transactions.reverse(),
  };
}

export { formatEther, parseEther };
