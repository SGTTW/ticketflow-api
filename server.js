const express = require('express');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const fs = require('fs').promises;
const path = require('path');
require('dotenv').config();

const app = express();

 
app.get('/', (req, res) => {
  res.json({ 
    message: '🎫 TicketFlow API Server is running!',
    endpoints: {
      auth: {
        login: 'POST /api/auth/login',
        signup: 'POST /api/auth/signup',
        me: 'GET /api/auth/me'
      },
      tickets: {
        list: 'GET /api/tickets',
        create: 'POST /api/tickets',
        update: 'PUT /api/tickets/:id',
        delete: 'DELETE /api/tickets/:id',
        stats: 'GET /api/tickets/stats'
      }
    },
    note: 'Use a REST client like Thunder Client or Postman to test endpoints'
  });
});


// Middleware
// app.use(cors());
app.use(cors({
  origin: [
    'https://ticketflow-react.onrender.com',
    'https://ticketflow-vue.onrender.com', 
    'https://ticketflow-twig.onrender.com',
    'http://localhost:3000',
    'http://localhost:5173'
  ],
  credentials: true
}));
app.use(express.json());


 
app.get('/', (req, res) => {
  res.json({ 
    message: '🎫 TicketFlow API Server is running!',
    endpoints: {
      auth: {
        login: 'POST /api/auth/login',
        signup: 'POST /api/auth/signup', 
        me: 'GET /api/auth/me'
      },
      tickets: {
        list: 'GET /api/tickets',
        create: 'POST /api/tickets',
        update: 'PUT /api/tickets/:id',
        delete: 'DELETE /api/tickets/:id',
        stats: 'GET /api/tickets/stats'
      }
    },
    note: 'Use Thunder Client or Postman to test endpoints'
  });
});

// Database file path
const DB_FILE = path.join(__dirname, 'db.json');

// Helper functions to work with JSON file
const readDB = async () => {
  try {
    const data = await fs.readFile(DB_FILE, 'utf8');
    return JSON.parse(data);
  } catch (error) {
    // Initialize with empty data if file doesn't exist
    const initialData = { users: [], tickets: [] };
    await writeDB(initialData);
    return initialData;
  }
};

const writeDB = async (data) => {
  await fs.writeFile(DB_FILE, JSON.stringify(data, null, 2));
};

// Generate ID helper
const generateId = () => Date.now().toString() + Math.random().toString(36).substr(2, 9);

// Auth Middleware (unchanged)
const auth = async (req, res, next) => {
  try {
    const token = req.header('Authorization')?.replace('Bearer ', '');
    if (!token) throw new Error();
    
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    req.userId = decoded.userId;
    next();
  } catch (error) {
    res.status(401).json({ success: false, message: 'Please authenticate' });
  }
};

// AUTH ROUTES (minimal changes)
app.post('/api/auth/signup', async (req, res) => {
  try {
    const { name, email, password } = req.body;
    const db = await readDB();
    
    // Check if user exists
    const existingUser = db.users.find(user => user.email === email);
    if (existingUser) {
      return res.status(400).json({ success: false, message: 'Email already registered' });
    }
    
    // Hash password
    const hashedPassword = await bcrypt.hash(password, 10);
    
    // Create user
    const user = {
      id: generateId(),
      name,
      email,
      password: hashedPassword,
      createdAt: new Date().toISOString()
    };
    
    db.users.push(user);
    await writeDB(db);
    
    // Generate token
    const token = jwt.sign({ userId: user.id }, process.env.JWT_SECRET);
    
    res.status(201).json({
      success: true,
      data: {
        user: { id: user.id, name: user.name, email: user.email },
        token
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

app.post('/api/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    const db = await readDB();
    
    // Find user
    const user = db.users.find(user => user.email === email);
    if (!user) {
      return res.status(401).json({ success: false, message: 'Invalid credentials' });
    }
    
    // Check password
    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(401).json({ success: false, message: 'Invalid credentials' });
    }
    
    // Generate token
    const token = jwt.sign({ userId: user.id }, process.env.JWT_SECRET);
    
    res.json({
      success: true,
      data: {
        user: { id: user.id, name: user.name, email: user.email },
        token
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

app.get('/api/auth/me', auth, async (req, res) => {
  try {
    const db = await readDB();
    const user = db.users.find(user => user.id === req.userId);
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }
    
    // Remove password from response
    const { password, ...userWithoutPassword } = user;
    res.json({ success: true, data: { user: userWithoutPassword } });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// TICKET ROUTES (minimal changes)
app.get('/api/tickets', auth, async (req, res) => {
  try {
    const db = await readDB();
    const tickets = db.tickets
      .filter(ticket => ticket.userId === req.userId)
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    
    res.json({ success: true, data: { tickets } });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

app.post('/api/tickets', auth, async (req, res) => {
  try {
    const db = await readDB();
    const ticket = {
      id: generateId(),
      ...req.body,
      userId: req.userId,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
    
    db.tickets.push(ticket);
    await writeDB(db);
    
    res.status(201).json({ success: true, data: { ticket } });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

app.put('/api/tickets/:id', auth, async (req, res) => {
  try {
    const db = await readDB();
    const ticketIndex = db.tickets.findIndex(
      ticket => ticket.id === req.params.id && ticket.userId === req.userId
    );
    
    if (ticketIndex === -1) {
      return res.status(404).json({ success: false, message: 'Ticket not found' });
    }
    
    const updatedTicket = {
      ...db.tickets[ticketIndex],
      ...req.body,
      updatedAt: new Date().toISOString()
    };
    
    db.tickets[ticketIndex] = updatedTicket;
    await writeDB(db);
    
    res.json({ success: true, data: { ticket: updatedTicket } });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

app.delete('/api/tickets/:id', auth, async (req, res) => {
  try {
    const db = await readDB();
    const ticketIndex = db.tickets.findIndex(
      ticket => ticket.id === req.params.id && ticket.userId === req.userId
    );
    
    if (ticketIndex === -1) {
      return res.status(404).json({ success: false, message: 'Ticket not found' });
    }
    
    db.tickets.splice(ticketIndex, 1);
    await writeDB(db);
    
    res.json({ success: true, message: 'Ticket deleted' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

app.get('/api/tickets/stats', auth, async (req, res) => {
  try {
    const db = await readDB();
    const tickets = db.tickets.filter(ticket => ticket.userId === req.userId);
    
    const stats = {
      total: tickets.length,
      open: tickets.filter(t => t.status === 'open').length,
      in_progress: tickets.filter(t => t.status === 'in_progress').length,
      closed: tickets.filter(t => t.status === 'closed').length
    };
    
    res.json({ success: true, data: { stats } });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => {
  console.log(`✅ API Server running on http://localhost:${PORT}`);
  console.log(`📁 Using JSON file database: db.json`);
});
