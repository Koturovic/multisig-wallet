const hre = require("hardhat");

async function main() {
  const required = Number(process.env.REQUIRED_CONFIRMATIONS || 2);

  let owners;
  if (process.env.OWNER_ADDRESSES) {
    owners = process.env.OWNER_ADDRESSES.split(",").map((a) => a.trim());
  } else {
    const [owner1, owner2, owner3] = await hre.ethers.getSigners();
    owners = [owner1.address, owner2.address, owner3.address];
  }

  if (owners.length < required) {
    throw new Error("Broj vlasnika mora biti >= prag M");
  }

  const MultiSigWallet = await hre.ethers.getContractFactory("MultiSigWallet");
  const wallet = await MultiSigWallet.deploy(owners, required);
  await wallet.waitForDeployment();

  const address = await wallet.getAddress();

  console.log("MultiSigWallet deployed to:", address);
  console.log("Owners:", owners.join(", "));
  console.log("Required confirmations (M):", required);
  console.log("Network:", hre.network.name);

  if (hre.network.name === "sepolia") {
    console.log("\nPostavite u frontend/.env:");
    console.log(`VITE_MULTISIG_ADDRESS=${address}`);
    console.log("\nPošaljite Sepolia ETH na adresu novčanika pre testiranja transakcija.");
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
