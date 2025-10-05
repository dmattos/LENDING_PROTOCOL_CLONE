// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

interface IERC20 {
    function transferFrom(address sender, address recipient, uint256 amount) external returns (bool);
    function transfer(address recipient, uint256 amount) external returns (bool);
    function balanceOf(address account) external view returns (uint256);
}

contract SimpleLendingPool {
    // User deposits: user => token => amount
    mapping(address => mapping(address => uint256)) public deposits;
    
    // User borrows: user => token => amount
    mapping(address => mapping(address => uint256)) public borrows;
    
    // Total deposits per token
    mapping(address => uint256) public totalDeposits;
    
    // Total borrows per token
    mapping(address => uint256) public totalBorrows;
    
    // Supported tokens
    mapping(address => bool) public supportedTokens;
    
    // Token prices (simplified - normally from oracle)
    mapping(address => uint256) public tokenPrices;
    
    // Track user's tokens
    mapping(address => address[]) private userTokens;
    mapping(address => mapping(address => bool)) private hasToken;
    
    address public owner;
    
    // Constants
    uint256 public constant COLLATERAL_RATIO = 150;
    
    // Events
    event Deposit(address indexed user, address indexed token, uint256 amount);
    event Withdraw(address indexed user, address indexed token, uint256 amount);
    event Borrow(address indexed user, address indexed token, uint256 amount);
    event Repay(address indexed user, address indexed token, uint256 amount);
    
    constructor() {
        owner = msg.sender;
    }
    
    modifier onlyOwner() {
        require(msg.sender == owner, "Not owner");
        _;
    }
    
    // Admin functions
    function addSupportedToken(address token, uint256 price) external onlyOwner {
        supportedTokens[token] = true;
        tokenPrices[token] = price;
    }
    
    function updatePrice(address token, uint256 price) external onlyOwner {
        require(supportedTokens[token], "Token not supported");
        tokenPrices[token] = price;
    }
    
    // Track tokens for user
    function _addUserToken(address user, address token) private {
        if (!hasToken[user][token]) {
            userTokens[user].push(token);
            hasToken[user][token] = true;
        }
    }
    
    // DEPOSIT
    function deposit(address token, uint256 amount) external {
        require(supportedTokens[token], "Token not supported");
        require(amount > 0, "Amount must be > 0");
        
        require(
            IERC20(token).transferFrom(msg.sender, address(this), amount),
            "Transfer failed"
        );
        
        _addUserToken(msg.sender, token);
        
        deposits[msg.sender][token] += amount;
        totalDeposits[token] += amount;
        
        emit Deposit(msg.sender, token, amount);
    }
    
    // BORROW
    function borrow(address token, uint256 amount) external {
        require(supportedTokens[token], "Token not supported");
        require(amount > 0, "Amount must be > 0");
        
        require(
            totalDeposits[token] >= totalBorrows[token] + amount,
            "Not enough liquidity"
        );
        
        _addUserToken(msg.sender, token);
        
        uint256 userCollateralValue = calculateCollateralValue(msg.sender);
        uint256 userBorrowValue = calculateBorrowValue(msg.sender);
        uint256 newBorrowValue = userBorrowValue + (amount * tokenPrices[token]) / 1e18;
        
        require(
            userCollateralValue * 100 >= newBorrowValue * COLLATERAL_RATIO,
            "Insufficient collateral"
        );
        
        borrows[msg.sender][token] += amount;
        totalBorrows[token] += amount;
        
        require(IERC20(token).transfer(msg.sender, amount), "Transfer failed");
        
        emit Borrow(msg.sender, token, amount);
    }
    
    // REPAY
    function repay(address token, uint256 amount) external {
        require(supportedTokens[token], "Token not supported");
        require(amount > 0, "Amount must be > 0");
        require(borrows[msg.sender][token] >= amount, "Repay exceeds borrow");
        
        require(
            IERC20(token).transferFrom(msg.sender, address(this), amount),
            "Transfer failed"
        );
        
        borrows[msg.sender][token] -= amount;
        totalBorrows[token] -= amount;
        
        emit Repay(msg.sender, token, amount);
    }
    
    // WITHDRAW
    function withdraw(address token, uint256 amount) external {
        require(supportedTokens[token], "Token not supported");
        require(amount > 0, "Amount must be > 0");
        require(deposits[msg.sender][token] >= amount, "Insufficient deposit");
        
        uint256 userCollateralValue = calculateCollateralValue(msg.sender);
        uint256 withdrawValue = (amount * tokenPrices[token]) / 1e18;
        uint256 newCollateralValue = userCollateralValue - withdrawValue;
        uint256 userBorrowValue = calculateBorrowValue(msg.sender);
        
        if (userBorrowValue > 0) {
            require(
                newCollateralValue * 100 >= userBorrowValue * COLLATERAL_RATIO,
                "Would break collateral ratio"
            );
        }
        
        deposits[msg.sender][token] -= amount;
        totalDeposits[token] -= amount;
        
        require(IERC20(token).transfer(msg.sender, amount), "Transfer failed");
        
        emit Withdraw(msg.sender, token, amount);
    }
    
    // Calculate total collateral value
    function calculateCollateralValue(address user) public view returns (uint256) {
        uint256 totalValue = 0;
        address[] memory tokens = userTokens[user];
        
        for (uint256 i = 0; i < tokens.length; i++) {
            address token = tokens[i];
            if (supportedTokens[token]) {
                uint256 depositAmount = deposits[user][token];
                if (depositAmount > 0) {
                    totalValue += (depositAmount * tokenPrices[token]) / 1e18;
                }
            }
        }
        
        return totalValue;
    }
    
    // Calculate total borrow value
    function calculateBorrowValue(address user) public view returns (uint256) {
        uint256 totalValue = 0;
        address[] memory tokens = userTokens[user];
        
        for (uint256 i = 0; i < tokens.length; i++) {
            address token = tokens[i];
            if (supportedTokens[token]) {
                uint256 borrowAmount = borrows[user][token];
                if (borrowAmount > 0) {
                    totalValue += (borrowAmount * tokenPrices[token]) / 1e18;
                }
            }
        }
        
        return totalValue;
    }
    
    // Helper functions
    function calculateCollateralValueForToken(address user, address token) public view returns (uint256) {
        if (!supportedTokens[token]) return 0;
        uint256 depositAmount = deposits[user][token];
        return (depositAmount * tokenPrices[token]) / 1e18;
    }
    
    function calculateBorrowValueForToken(address user, address token) public view returns (uint256) {
        if (!supportedTokens[token]) return 0;
        uint256 borrowAmount = borrows[user][token];
        return (borrowAmount * tokenPrices[token]) / 1e18;
    }
    
    function getHealthFactor(address user) public view returns (uint256) {
        uint256 borrowValue = calculateBorrowValue(user);
        
        if (borrowValue == 0) {
            return type(uint256).max;
        }
        
        uint256 collateralValue = calculateCollateralValue(user);
        return (collateralValue * 100) / borrowValue;
    }
    
    // View functions
    function getUserDeposit(address user, address token) external view returns (uint256) {
        return deposits[user][token];
    }
    
    function getUserBorrow(address user, address token) external view returns (uint256) {
        return borrows[user][token];
    }
    
    function getAvailableLiquidity(address token) external view returns (uint256) {
        return totalDeposits[token] - totalBorrows[token];
    }
}