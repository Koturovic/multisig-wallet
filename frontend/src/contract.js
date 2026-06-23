export const MULTISIG_ABI = [
  "function owners(uint256) view returns (address)",
  "function isOwner(address) view returns (bool)",
  "function required() view returns (uint256)",
  "function getOwners() view returns (address[])",
  "function getTransactionCount() view returns (uint256)",
  "function getTransaction(uint256 txId) view returns (address to, uint256 value, bytes data, bool executed, uint256 numConfirmations, uint256 proposedAt, uint256 executedAt)",
  "function getConfirmations(uint256 txId) view returns (address[])",
  "function isConfirmed(uint256 txId, address owner) view returns (bool)",
  "function submitTransaction(address to, uint256 value, bytes data) returns (uint256 txId)",
  "function confirmTransaction(uint256 txId)",
  "function revokeConfirmation(uint256 txId)",
  "function executeTransaction(uint256 txId)",
  "event SubmitTransaction(uint256 indexed txId, address indexed proposer, address indexed to, uint256 value, bytes data, uint256 timestamp)",
  "event ConfirmTransaction(uint256 indexed txId, address indexed owner, uint256 confirmationCount, uint256 timestamp)",
  "event RevokeConfirmation(uint256 indexed txId, address indexed owner, uint256 confirmationCount, uint256 timestamp)",
  "event ExecuteTransaction(uint256 indexed txId, address indexed executor, uint256 timestamp)",
  "event Deposit(address indexed sender, uint256 amount, uint256 timestamp)",
];

export const SEPOLIA_CHAIN_ID = 11155111n;
export const SEPOLIA_CHAIN_ID_HEX = "0xaa36a7";

export const CONTRACT_ADDRESS = import.meta.env.VITE_MULTISIG_ADDRESS || "";
