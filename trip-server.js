const express = require("express");
const cors = require("cors");
const app = express();

app.use(cors());
app.use(express.json());

// In-memory storage for trip data
let currentTrip = {
  isActive: false,
  members: [],
  expenses: [],
  startDate: null
};

// Start a new trip
app.post("/trip/start", (req, res) => {
  const { members } = req.body;
  
  if (!members || !Array.isArray(members) || members.length < 2) {
    return res.status(400).json({ 
      error: "ต้องมีสมาชิกอย่างน้อย 2 คน" 
    });
  }

  currentTrip = {
    isActive: true,
    members: members.map(name => ({
      name: name.trim(),
      totalPaid: 0,
      totalOwed: 0,
      balance: 0
    })),
    expenses: [],
    startDate: new Date().toISOString()
  };

  res.json({ 
    success: true, 
    message: "เริ่มทริปเรียบร้อย",
    trip: currentTrip 
  });
});

// Add an expense
app.post("/trip/expense", (req, res) => {
  const { payer, amount, description, participants } = req.body;

  if (!currentTrip.isActive) {
    return res.status(400).json({ error: "ยังไม่ได้เริ่มทริป" });
  }

  if (!payer || !amount || !participants || participants.length === 0) {
    return res.status(400).json({ 
      error: "กรุณากรอกข้อมูลให้ครบถ้วน" 
    });
  }

  const expense = {
    id: Date.now(),
    payer: payer.trim(),
    amount: parseFloat(amount),
    description: description || "ไม่ระบุ",
    participants: participants.map(p => p.trim()),
    date: new Date().toISOString(),
    perPerson: parseFloat(amount) / participants.length
  };

  currentTrip.expenses.push(expense);

  // Update member balances
  const payerMember = currentTrip.members.find(m => m.name === expense.payer);
  if (payerMember) {
    payerMember.totalPaid += expense.amount;
  }

  expense.participants.forEach(participantName => {
    const member = currentTrip.members.find(m => m.name === participantName);
    if (member) {
      member.totalOwed += expense.perPerson;
    }
  });

  // Calculate net balance for each member
  currentTrip.members.forEach(member => {
    member.balance = member.totalPaid - member.totalOwed;
  });

  res.json({ 
    success: true, 
    message: "เพิ่มรายการค่าใช้จ่ายเรียบร้อย",
    expense 
  });
});

// Get current trip summary
app.get("/trip/summary", (req, res) => {
  if (!currentTrip.isActive) {
    return res.status(400).json({ error: "ยังไม่ได้เริ่มทริป" });
  }

  res.json(currentTrip);
});

// Calculate settlements and end trip
app.post("/trip/end", (req, res) => {
  if (!currentTrip.isActive) {
    return res.status(400).json({ error: "ยังไม่ได้เริ่มทริป" });
  }

  // Calculate who owes whom using greedy algorithm
  const settlements = calculateSettlements(currentTrip.members);

  const summary = {
    members: currentTrip.members,
    expenses: currentTrip.expenses,
    settlements: settlements,
    totalExpenses: currentTrip.expenses.reduce((sum, exp) => sum + exp.amount, 0),
    endDate: new Date().toISOString()
  };

  // Mark trip as inactive
  currentTrip.isActive = false;

  res.json({
    success: true,
    message: "จบทริปเรียบร้อย",
    summary
  });
});

// Reset trip
app.post("/trip/reset", (req, res) => {
  currentTrip = {
    isActive: false,
    members: [],
    expenses: [],
    startDate: null
  };

  res.json({ 
    success: true, 
    message: "รีเซ็ตข้อมูลเรียบร้อย" 
  });
});

// Settlement calculation algorithm
function calculateSettlements(members) {
  // Create copies to avoid modifying original data
  const creditors = []; // People who should receive money (positive balance)
  const debtors = [];   // People who owe money (negative balance)

  members.forEach(member => {
    if (member.balance > 0.01) { // Small threshold for floating point
      creditors.push({ name: member.name, amount: member.balance });
    } else if (member.balance < -0.01) {
      debtors.push({ name: member.name, amount: Math.abs(member.balance) });
    }
  });

  const settlements = [];

  // Greedy algorithm to minimize number of transactions
  let i = 0, j = 0;
  while (i < creditors.length && j < debtors.length) {
    const creditor = creditors[i];
    const debtor = debtors[j];

    const settleAmount = Math.min(creditor.amount, debtor.amount);

    if (settleAmount > 0.01) { // Only add if amount is significant
      settlements.push({
        from: debtor.name,
        to: creditor.name,
        amount: Math.round(settleAmount * 100) / 100 // Round to 2 decimal places
      });
    }

    creditor.amount -= settleAmount;
    debtor.amount -= settleAmount;

    if (creditor.amount < 0.01) i++;
    if (debtor.amount < 0.01) j++;
  }

  return settlements;
}

const PORT = 5001;
app.listen(PORT, () => {
  console.log(`Trip Expense Server running on port ${PORT}`);
  console.log(`เซิร์ฟเวอร์จัดการค่าใช้จ่ายทริปทำงานที่พอร์ต ${PORT}`);
});
