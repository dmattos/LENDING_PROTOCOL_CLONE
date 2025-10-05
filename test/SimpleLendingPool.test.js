const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("SimpleLendingPool - Step by Step", function () {
  let lendingPool;
  let usdc;
  let weth;
  let owner;
  let alice;

  beforeEach(async function () {
    // Get test accounts
    [owner, alice] = await ethers.getSigners();
    
    console.log("Owner address:", owner.address);
    console.log("Alice address:", alice.address);

    // Deploy MockERC20 for USDC
    const MockERC20 = await ethers.getContractFactory("MockERC20");
    usdc = await MockERC20.deploy(
      "Mock USDC",
      "USDC",
      ethers.parseUnits("1000000", 18) // 1 million
    );
    await usdc.waitForDeployment();
    console.log("USDC deployed to:", await usdc.getAddress());

    // Deploy MockERC20 for WETH
    weth = await MockERC20.deploy(
      "Mock WETH",
      "WETH",
      ethers.parseUnits("10000", 18) // 10k
    );
    await weth.waitForDeployment();
    console.log("WETH deployed to:", await weth.getAddress());

    // Deploy LendingPool
    const SimpleLendingPool = await ethers.getContractFactory("SimpleLendingPool");
    lendingPool = await SimpleLendingPool.deploy();
    await lendingPool.waitForDeployment();
    console.log("LendingPool deployed to:", await lendingPool.getAddress());

    // Setup: Add supported tokens with CURRENT prices
    const usdcPrice = ethers.parseEther("1"); // $1
    const wethPrice = ethers.parseEther("4475"); // $4475 (current ETH price)
    
    await lendingPool.addSupportedToken(await usdc.getAddress(), usdcPrice);
    await lendingPool.addSupportedToken(await weth.getAddress(), wethPrice);
    
    console.log("✅ Tokens added as supported");
    console.log("   USDC price: $1");
    console.log("   WETH price: $4475");

    // Give Alice some tokens
    await usdc.transfer(alice.address, ethers.parseUnits("10000", 18));
    await weth.transfer(alice.address, ethers.parseUnits("10", 18));
    
    console.log("✅ Tokens sent to Alice\n");
  });

  it("Step 1: Should deploy contracts successfully", async function () {
    expect(await lendingPool.owner()).to.equal(owner.address);
    console.log("✅ Owner is correct");
    
    expect(await lendingPool.supportedTokens(await usdc.getAddress())).to.be.true;
    console.log("✅ USDC is supported");
    
    expect(await lendingPool.supportedTokens(await weth.getAddress())).to.be.true;
    console.log("✅ WETH is supported");
  });

  it("Step 2: Alice should be able to deposit USDC", async function () {
    const depositAmount = ethers.parseUnits("1000", 18);
    
    // Check Alice's balance before
    const balanceBefore = await usdc.balanceOf(alice.address);
    console.log("Alice USDC balance before:", ethers.formatUnits(balanceBefore, 18));
    
    // Approve the lending pool to spend Alice's USDC
    await usdc.connect(alice).approve(await lendingPool.getAddress(), depositAmount);
    console.log("✅ Alice approved LendingPool to spend USDC");
    
    // Deposit
    await lendingPool.connect(alice).deposit(await usdc.getAddress(), depositAmount);
    console.log("✅ Alice deposited 1000 USDC");
    
    // Check deposit was recorded
    const deposit = await lendingPool.getUserDeposit(alice.address, await usdc.getAddress());
    expect(deposit).to.equal(depositAmount);
    console.log("✅ Deposit recorded correctly:", ethers.formatUnits(deposit, 18), "USDC");
    
    // Check Alice's balance after
    const balanceAfter = await usdc.balanceOf(alice.address);
    console.log("Alice USDC balance after:", ethers.formatUnits(balanceAfter, 18));
  });

  it("Step 3: Alice should be able to borrow WETH against USDC collateral", async function () {
    // Alice deposits USDC as collateral
    // With WETH at $4475, she needs more collateral
    const depositAmount = ethers.parseUnits("7000", 18); // $7000 worth of USDC
    await usdc.connect(alice).approve(await lendingPool.getAddress(), depositAmount);
    await lendingPool.connect(alice).deposit(await usdc.getAddress(), depositAmount);
    console.log("✅ Alice deposited 7000 USDC as collateral ($7000)");
    
    // Owner needs to deposit WETH to provide liquidity
    const wethLiquidity = ethers.parseUnits("5", 18);
    await weth.connect(owner).approve(await lendingPool.getAddress(), wethLiquidity);
    await lendingPool.connect(owner).deposit(await weth.getAddress(), wethLiquidity);
    console.log("✅ Owner provided 5 WETH liquidity");
    
    // Alice borrows WETH
    // With $7000 collateral, she can borrow $7000/1.5 = $4666 worth
    // At $4475/WETH, that's 1.04 WETH
    // Let's borrow 1 WETH to be safe
    const borrowAmount = ethers.parseUnits("1", 18);
    
    const wethBalanceBefore = await weth.balanceOf(alice.address);
    console.log("Alice WETH before borrow:", ethers.formatUnits(wethBalanceBefore, 18));
    
    await lendingPool.connect(alice).borrow(await weth.getAddress(), borrowAmount);
    console.log("✅ Alice borrowed 1 WETH ($4475 value)");
    
    const wethBalanceAfter = await weth.balanceOf(alice.address);
    console.log("Alice WETH after borrow:", ethers.formatUnits(wethBalanceAfter, 18));
    
    // Check borrow was recorded
    const borrow = await lendingPool.getUserBorrow(alice.address, await weth.getAddress());
    expect(borrow).to.equal(borrowAmount);
    console.log("✅ Borrow recorded correctly:", ethers.formatUnits(borrow, 18), "WETH");
    console.log("   Collateral: $7000");
    console.log("   Borrowed: $4475");
    console.log("   Collateral Ratio:", (7000/4475).toFixed(2) + "x");
  });

  it("Step 4: Alice should be able to repay borrowed WETH", async function () {
    // Setup: deposit and borrow
    const depositAmount = ethers.parseUnits("7000", 18);
    await usdc.connect(alice).approve(await lendingPool.getAddress(), depositAmount);
    await lendingPool.connect(alice).deposit(await usdc.getAddress(), depositAmount);
    
    const wethLiquidity = ethers.parseUnits("5", 18);
    await weth.connect(owner).approve(await lendingPool.getAddress(), wethLiquidity);
    await lendingPool.connect(owner).deposit(await weth.getAddress(), wethLiquidity);
    
    const borrowAmount = ethers.parseUnits("1", 18);
    await lendingPool.connect(alice).borrow(await weth.getAddress(), borrowAmount);
    console.log("✅ Alice borrowed 1 WETH");
    
    // Now repay
    const repayAmount = ethers.parseUnits("1", 18);
    await weth.connect(alice).approve(await lendingPool.getAddress(), repayAmount);
    await lendingPool.connect(alice).repay(await weth.getAddress(), repayAmount);
    console.log("✅ Alice repaid 1 WETH");
    
    // Check borrow is now 0
    const borrowAfter = await lendingPool.getUserBorrow(alice.address, await weth.getAddress());
    expect(borrowAfter).to.equal(0);
    console.log("✅ Borrow balance is now 0");
  });

  it("Step 5: Alice should be able to withdraw after repaying", async function () {
    // Setup: deposit, borrow, and repay
    const depositAmount = ethers.parseUnits("7000", 18);
    await usdc.connect(alice).approve(await lendingPool.getAddress(), depositAmount);
    await lendingPool.connect(alice).deposit(await usdc.getAddress(), depositAmount);
    
    const wethLiquidity = ethers.parseUnits("5", 18);
    await weth.connect(owner).approve(await lendingPool.getAddress(), wethLiquidity);
    await lendingPool.connect(owner).deposit(await weth.getAddress(), wethLiquidity);
    
    const borrowAmount = ethers.parseUnits("1", 18);
    await lendingPool.connect(alice).borrow(await weth.getAddress(), borrowAmount);
    
    await weth.connect(alice).approve(await lendingPool.getAddress(), borrowAmount);
    await lendingPool.connect(alice).repay(await weth.getAddress(), borrowAmount);
    console.log("✅ Setup complete: deposited, borrowed, repaid");
    
    // Now withdraw
    const withdrawAmount = ethers.parseUnits("7000", 18);
    const usdcBalanceBefore = await usdc.balanceOf(alice.address);
    
    await lendingPool.connect(alice).withdraw(await usdc.getAddress(), withdrawAmount);
    console.log("✅ Alice withdrew 7000 USDC");
    
    const usdcBalanceAfter = await usdc.balanceOf(alice.address);
    console.log("Alice got back:", ethers.formatUnits(usdcBalanceAfter - usdcBalanceBefore, 18), "USDC");
    
    // Check deposit is now 0
    const depositAfter = await lendingPool.getUserDeposit(alice.address, await usdc.getAddress());
    expect(depositAfter).to.equal(0);
    console.log("✅ Deposit balance is now 0");
  });
});