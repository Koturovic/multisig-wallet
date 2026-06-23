// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/**
 * @title MultiSigWallet
 * @notice M-of-N multisignature novcanik sa predlogom, odobrenjem i izvrsenjem transakcija.
 */
contract MultiSigWallet is ReentrancyGuard {
    event Deposit(address indexed sender, uint256 amount, uint256 timestamp);
    event SubmitTransaction(
        uint256 indexed txId,
        address indexed proposer,
        address indexed to,
        uint256 value,
        bytes data,
        uint256 timestamp
    );
    event ConfirmTransaction(
        uint256 indexed txId,
        address indexed owner,
        uint256 confirmationCount,
        uint256 timestamp
    );
    event RevokeConfirmation(
        uint256 indexed txId,
        address indexed owner,
        uint256 confirmationCount,
        uint256 timestamp
    );
    event ExecuteTransaction(
        uint256 indexed txId,
        address indexed executor,`	
        uint256 timestamp
    );
    // ova struktura pakuje sve podatke o jednom predlogu transakcije na jednom mestu
    struct Transaction {
        address to; // adresa primaoca
        uint256 value; // kolicina ETH koja se salje
        bytes data;	
        bool executed;	// da li je transakcija vec izvrsena 
        uint256 numConfirmations; // trenutni broj odobravanja 
        uint256 proposedAt;	// kada je predlozena
        uint256 executedAt;	// kada je izvresena
    }

    address[] public owners;
    mapping(address => bool) public isOwner;
    uint256 public required;f

    Transaction[] public transactions;
    mapping(uint256 => mapping(address => bool)) public isConfirmed;

    modifier onlyOwner() {
        require(isOwner[msg.sender], "Not an owner");
        _;
    }

    modifier txExists(uint256 txId) {
        require(txId < transactions.length, "Transaction does not exist");
        _;
    }

    modifier notExecuted(uint256 txId) {
        require(!transactions[txId].executed, "Transaction already executed");
        _;
    }

    modifier notConfirmed(uint256 txId) {
        require(!isConfirmed[txId][msg.sender], "Transaction already confirmed");
        _;
    }

    constructor(address[] memory _owners, uint256 _required) {
        require(_owners.length > 0, "Owners required");
        require(_required > 0 && _required <= _owners.length, "Invalid required number");

        for (uint256 i = 0; i < _owners.length; i++) {
            address owner = _owners[i];
            require(owner != address(0), "Invalid owner");
            require(!isOwner[owner], "Owner not unique");
            isOwner[owner] = true;
            owners.push(owner);
        }

        required = _required;
    }

    receive() external payable {
        if (msg.value > 0) {
            emit Deposit(msg.sender, msg.value, block.timestamp);
        }
    }

    function submitTransaction(
        address to,
        uint256 value,
        bytes calldata data
    ) external onlyOwner returns (uint256 txId) {
        txId = transactions.length;
        transactions.push(
            Transaction({
                to: to,
                value: value,
                data: data,
                executed: false,
                numConfirmations: 0,
                proposedAt: block.timestamp,
                executedAt: 0
            })
        );

        emit SubmitTransaction(txId, msg.sender, to, value, data, block.timestamp);
    }

    function confirmTransaction(uint256 txId)
        external
        onlyOwner
        txExists(txId)
        notExecuted(txId)
        notConfirmed(txId)
    {
        Transaction storage txn = transactions[txId];
        isConfirmed[txId][msg.sender] = true;
        txn.numConfirmations += 1;

        emit ConfirmTransaction(txId, msg.sender, txn.numConfirmations, block.timestamp);
    }

    function revokeConfirmation(uint256 txId)
        external
        onlyOwner
        txExists(txId)
        notExecuted(txId)
    {
        require(isConfirmed[txId][msg.sender], "Transaction not confirmed");

        Transaction storage txn = transactions[txId];
        isConfirmed[txId][msg.sender] = false;
        txn.numConfirmations -= 1;

        emit RevokeConfirmation(txId, msg.sender, txn.numConfirmations, block.timestamp);
    }

    function executeTransaction(uint256 txId)
        external
        onlyOwner
        txExists(txId)
        notExecuted(txId)
        nonReentrant
    {
        Transaction storage txn = transactions[txId];
        require(txn.numConfirmations >= required, "Not enough confirmations");

        txn.executed = true;
        txn.executedAt = block.timestamp;

        emit ExecuteTransaction(txId, msg.sender, block.timestamp);

        (bool success, ) = txn.to.call{value: txn.value}(txn.data);
        require(success, "Transaction failed");
    }

    function addOwner(address owner) external {
        require(msg.sender == address(this), "Only via multisig");
        require(owner != address(0), "Invalid owner");
        require(!isOwner[owner], "Already owner");

        isOwner[owner] = true;
        owners.push(owner);
    }

    function removeOwner(address owner) external {
        require(msg.sender == address(this), "Only via multisig");
        require(isOwner[owner], "Not an owner");
        require(owners.length - 1 >= required, "Would break required threshold");

        isOwner[owner] = false;
        for (uint256 i = 0; i < owners.length; i++) {
            if (owners[i] == owner) {
                owners[i] = owners[owners.length - 1];
                owners.pop();
                break;
            }
        }
    }

    function replaceOwner(address oldOwner, address newOwner) external {
        require(msg.sender == address(this), "Only via multisig");
        require(isOwner[oldOwner], "Not an owner");
        require(newOwner != address(0), "Invalid owner");
        require(!isOwner[newOwner], "Already owner");

        for (uint256 i = 0; i < owners.length; i++) {
            if (owners[i] == oldOwner) {
                owners[i] = newOwner;
                break;
            }
        }
        isOwner[oldOwner] = false;
        isOwner[newOwner] = true;
    }

    function changeRequired(uint256 newRequired) external {
        require(msg.sender == address(this), "Only via multisig");
        require(newRequired > 0 && newRequired <= owners.length, "Invalid required");

        required = newRequired;
    }

    function getOwners() external view returns (address[] memory) {
        return owners;
    }

    function getTransactionCount() external view returns (uint256) {
        return transactions.length;
    }

    function getTransaction(uint256 txId)
        external
        view
        txExists(txId)
        returns (
            address to,
            uint256 value,
            bytes memory data,
            bool executed,
            uint256 numConfirmations,
            uint256 proposedAt,
            uint256 executedAt
        )
    {
        Transaction storage txn = transactions[txId];
        return (
            txn.to,
            txn.value,
            txn.data,
            txn.executed,
            txn.numConfirmations,
            txn.proposedAt,
            txn.executedAt
        );
    }

    function getConfirmations(uint256 txId)
        external
        view
        txExists(txId)
        returns (address[] memory confirmations)
    {
        confirmations = new address[](transactions[txId].numConfirmations);
        uint256 count = 0;
        for (uint256 i = 0; i < owners.length; i++) {
            if (isConfirmed[txId][owners[i]]) {
                confirmations[count] = owners[i];
                count++;
            }
        }
    }
}
