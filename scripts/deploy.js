/*Run npx hardhat test to see the test passing*/

const hre = require("hardhat");

async function main() {
  console.log("🚀 Starting deployment...\n");

  const [deployer] = await hre.ethers.getSigners();
  console.log("Deploying with account:", deployer.address);
  console.log("Account balance:", hre.ethers.formatEther(await hre.ethers.provider.getBalance(deployer.address)), "ETH\n");

  // Deploy Mock USDC
  console.log("📝 Deploying Mock USDC...");
  const MockERC20 = await hre.ethers.getContractFactory("MockERC20");
  const usdc = await MockERC20.deploy(
    "Mock USDC",
    "USDC",
    hre.ethers.parseUnits("1000000", 18)
  );
  await usdc.waitForDeployment();
  const usdcAddress = await usdc.getAddress();
  console.log("✅ USDC deployed to:", usdcAddress);

  // Deploy Mock WETH
  console.log("\n📝 Deploying Mock WETH...");
  const weth = await MockERC20.deploy(
    "Mock WETH",
    "WETH",
    hre.ethers.parseUnits("10000", 18)
  );
  await weth.waitForDeployment();
  const wethAddress = await weth.getAddress();
  console.log("✅ WETH deployed to:", wethAddress);

  // Deploy LendingPool
  console.log("\n📝 Deploying LendingPool...");
  const LendingPool = await hre.ethers.getContractFactory("SimpleLendingPool");
  const lendingPool = await LendingPool.deploy();
  await lendingPool.waitForDeployment();
  const poolAddress = await lendingPool.getAddress();
  console.log("✅ LendingPool deployed to:", poolAddress);

  // Configure pool
  console.log("\n⚙️  Configuring LendingPool...");
  await lendingPool.addSupportedToken(usdcAddress, hre.ethers.parseEther("1"));
  await lendingPool.addSupportedToken(wethAddress, hre.ethers.parseEther("4475"));
  console.log("✅ Tokens configured (USDC: $1, WETH: $4475)");

  // Mint tokens to deployer
  console.log("\n💰 Minting tokens to deployer...");
  await usdc.mint(deployer.address, hre.ethers.parseUnits("100000", 18));
  await weth.mint(deployer.address, hre.ethers.parseUnits("50", 18));
  console.log("✅ Minted 100,000 USDC and 50 WETH");

  // Summary
  console.log("\n" + "=".repeat(70));
  console.log("📋 DEPLOYMENT SUMMARY");
  console.log("=".repeat(70));
  console.log("\n🔗 Contract Addresses:");
  console.log("   LendingPool:", poolAddress);
  console.log("   USDC:       ", usdcAddress);
  console.log("   WETH:       ", wethAddress);
  console.log("\n💵 Token Prices:");
  console.log("   USDC: $1");
  console.log("   WETH: $4,475");
  console.log("\n💼 Your Balance:");
  console.log("   100,000 USDC");
  console.log("   50 WETH");
  console.log("\n" + "=".repeat(70));
  
  // Save to file for easy access
  const fs = require('fs');
  const deploymentInfo = {
    network: "localhost",
    lendingPool: poolAddress,
    usdc: usdcAddress,
    weth: wethAddress,
    deployer: deployer.address
  };
  
  fs.writeFileSync(
    'deployment-info.json',
    JSON.stringify(deploymentInfo, null, 2)
  );
  console.log("\n💾 Deployment info saved to deployment-info.json");
  console.log("\n🎉 Deployment complete! Ready to interact with MetaMask!\n");
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });

