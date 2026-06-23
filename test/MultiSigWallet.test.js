const { expect } = require("chai");
const { ethers } = require("hardhat");
const { anyValue } = require("@nomicfoundation/hardhat-chai-matchers/withArgs");

describe("MultiSigWallet", function () {
  let wallet;
  let owner1;
  let owner2;
  let owner3;
  let outsider;
  let owners;

  beforeEach(async function () {
    [owner1, owner2, owner3, outsider] = await ethers.getSigners();
    owners = [owner1.address, owner2.address, owner3.address];

    const MultiSigWallet = await ethers.getContractFactory("MultiSigWallet");
    wallet = await MultiSigWallet.deploy(owners, 2);
    await wallet.waitForDeployment();

    await owner1.sendTransaction({
      to: await wallet.getAddress(),
      value: ethers.parseEther("10"),
    });
  });

  describe("Deployment", function () {
    it("postavlja vlasnike i prag M", async function () {
      expect(await wallet.required()).to.equal(2);
      expect(await wallet.getOwners()).to.deep.equal(owners);
      expect(await wallet.isOwner(owner1.address)).to.be.true;
      expect(await wallet.isOwner(outsider.address)).to.be.false;
    });

    it("odbija nevalidan konstruktor", async function () {
      const MultiSigWallet = await ethers.getContractFactory("MultiSigWallet");

      await expect(MultiSigWallet.deploy([], 1)).to.be.revertedWith(
        "Owners required"
      );
      await expect(MultiSigWallet.deploy(owners, 0)).to.be.revertedWith(
        "Invalid required number"
      );
      await expect(MultiSigWallet.deploy(owners, 4)).to.be.revertedWith(
        "Invalid required number"
      );
    });
  });

  describe("Predlaganje transakcije", function () {
    it("vlasnik moze da predlozi transakciju i emituje dogadjaj", async function () {
      const to = outsider.address;
      const value = ethers.parseEther("1");
      const data = "0x";

      await expect(wallet.connect(owner1).submitTransaction(to, value, data))
        .to.emit(wallet, "SubmitTransaction")
        .withArgs(0, owner1.address, to, value, data, anyValue);

      const txn = await wallet.getTransaction(0);
      expect(txn.to).to.equal(to);
      expect(txn.value).to.equal(value);
      expect(txn.executed).to.be.false;
      expect(txn.numConfirmations).to.equal(0);
      expect(txn.proposedAt).to.be.gt(0);
    });

    it("nevlasnik ne moze da predlozi transakciju", async function () {
      await expect(
        wallet
          .connect(outsider)
          .submitTransaction(outsider.address, 0, "0x")
      ).to.be.revertedWith("Not an owner");
    });
  });

  describe("Odobrenja", function () {
    beforeEach(async function () {
      await wallet
        .connect(owner1)
        .submitTransaction(outsider.address, ethers.parseEther("1"), "0x");
    });

    it("vlasnik moze da odobri transakciju jednom", async function () {
      await expect(wallet.connect(owner1).confirmTransaction(0))
        .to.emit(wallet, "ConfirmTransaction")
        .withArgs(0, owner1.address, 1, anyValue);

      expect(await wallet.isConfirmed(0, owner1.address)).to.be.true;
      expect((await wallet.getTransaction(0)).numConfirmations).to.equal(1);
    });

    it("sprecava dvostruko odobrenje istog vlasnika", async function () {
      await wallet.connect(owner1).confirmTransaction(0);

      await expect(
        wallet.connect(owner1).confirmTransaction(0)
      ).to.be.revertedWith("Transaction already confirmed");
    });

    it("vlasnik moze da opozove odobrenje", async function () {
      await wallet.connect(owner1).confirmTransaction(0);

      await expect(wallet.connect(owner1).revokeConfirmation(0))
        .to.emit(wallet, "RevokeConfirmation")
        .withArgs(0, owner1.address, 0, anyValue);

      expect(await wallet.isConfirmed(0, owner1.address)).to.be.false;
      expect((await wallet.getTransaction(0)).numConfirmations).to.equal(0);
    });

    it("nevlasnik ne moze da odobri", async function () {
      await expect(
        wallet.connect(outsider).confirmTransaction(0)
      ).to.be.revertedWith("Not an owner");
    });
  });

  describe("Izvrsenje", function () {
    beforeEach(async function () {
      await wallet
        .connect(owner1)
        .submitTransaction(outsider.address, ethers.parseEther("1"), "0x");
    });

    it("izvrsava transakciju kada je dostignut prag M", async function () {
      await wallet.connect(owner1).confirmTransaction(0);
      await wallet.connect(owner2).confirmTransaction(0);

      const balanceBefore = await ethers.provider.getBalance(outsider.address);

      await expect(wallet.connect(owner3).executeTransaction(0))
        .to.emit(wallet, "ExecuteTransaction")
        .withArgs(0, owner3.address, anyValue);

      const balanceAfter = await ethers.provider.getBalance(outsider.address);
      expect(balanceAfter - balanceBefore).to.equal(ethers.parseEther("1"));

      const txn = await wallet.getTransaction(0);
      expect(txn.executed).to.be.true;
      expect(txn.executedAt).to.be.gt(0);
    });

    it("odbija izvrsenje pre dostizanja praga", async function () {
      await wallet.connect(owner1).confirmTransaction(0);

      await expect(
        wallet.connect(owner2).executeTransaction(0)
      ).to.be.revertedWith("Not enough confirmations");
    });

    it("sprecava ponovno izvrsenje", async function () {
      await wallet.connect(owner1).confirmTransaction(0);
      await wallet.connect(owner2).confirmTransaction(0);
      await wallet.connect(owner1).executeTransaction(0);

      await expect(
        wallet.connect(owner2).executeTransaction(0)
      ).to.be.revertedWith("Transaction already executed");
    });
  });

  describe("Promena vlasnika i praga kroz multisig", function () {
    it("menja prag samo kroz izvrsenu multisig transakciju", async function () {
      const iface = new ethers.Interface([
        "function changeRequired(uint256 newRequired)",
      ]);
      const data = iface.encodeFunctionData("changeRequired", [3]);

      await wallet
        .connect(owner1)
        .submitTransaction(await wallet.getAddress(), 0, data);
      await wallet.connect(owner1).confirmTransaction(0);
      await wallet.connect(owner2).confirmTransaction(0);
      await wallet.connect(owner1).executeTransaction(0);

      expect(await wallet.required()).to.equal(3);
    });

    it("direktan poziv changeRequired nije dozvoljen", async function () {
      await expect(wallet.changeRequired(3)).to.be.revertedWith(
        "Only via multisig"
      );
    });

    it("dodaje novog vlasnika kroz multisig", async function () {
      const iface = new ethers.Interface(["function addOwner(address owner)"]);
      const data = iface.encodeFunctionData("addOwner", [outsider.address]);

      await wallet
        .connect(owner1)
        .submitTransaction(await wallet.getAddress(), 0, data);
      await wallet.connect(owner1).confirmTransaction(0);
      await wallet.connect(owner2).confirmTransaction(0);
      await wallet.connect(owner1).executeTransaction(0);

      expect(await wallet.isOwner(outsider.address)).to.be.true;
    });
  });

  describe("getConfirmations", function () {
    it("vraca listu vlasnika koji su odobrili", async function () {
      await wallet
        .connect(owner1)
        .submitTransaction(outsider.address, ethers.parseEther("0.5"), "0x");
      await wallet.connect(owner1).confirmTransaction(0);
      await wallet.connect(owner2).confirmTransaction(0);

      const confirmations = await wallet.getConfirmations(0);
      expect(confirmations).to.deep.equal([owner1.address, owner2.address]);
    });
  });
});
