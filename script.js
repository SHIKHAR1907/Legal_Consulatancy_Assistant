const QUICK_QUESTIONS = {
  "General":         ["What is the difference between civil and criminal law?", "How do I file an FIR?", "What rights do I have if arrested?"],
  "Family Law":      ["What are grounds for divorce?", "How is child custody determined?", "What is a legal separation?"],
  "Property Law":    ["What documents do I need to buy a property?", "What is a title deed?", "Can a landlord evict me without notice?"],
  "Criminal Law":    ["What is bail and how does it work?", "Do I have the right to a lawyer?", "What is the difference between IPC 302 and 304?"],
  "Labour Law":      ["What is wrongful termination?", "How many leaves am I entitled to?", "Can my employer withhold my salary?"],
  "Consumer Rights": ["How do I file a consumer complaint?", "What is the cooling-off period for purchases?", "What is a defective product claim?"],
  "Contract Law":    ["Is a verbal agreement legally binding?", "What makes a contract void?", "What is a breach of contract?"],
  "Corporate Law":   ["How do I register a company?", "What is the difference between LLP and Pvt Ltd?", "What are director liabilities?"],
  "Immigration Law": ["How do I apply for a work visa?", "What is the process for citizenship?", "Can I sponsor my family member?"],
  "Intellectual Property": ["How do I patent an invention?", "What is trademark infringement?", "How long does copyright last?"],
  "Tax Law":         ["What are the penalties for late filing?", "How are capital gains taxed?", "What deductions can a freelancer claim?"],
  "Environmental Law": ["What are industrial pollution regulations?", "How to get environmental clearance?", "What are the rules for waste disposal?"],
  "Cyber Law":       ["How do I report online fraud?", "What is considered cyberstalking?", "Are digital signatures legally valid?"],
  "Constitutional Law": ["What are my fundamental rights?", "Can the government acquire my land?", "What is a writ petition?"]
};

let messages = [];
let currentDomain = "General";
let isLoading = false;

const chatMessages = document.getElementById('chatMessages');
const userInput    = document.getElementById('userInput');
const sendBtn      = document.getElementById('sendBtn');
const welcomeScreen = document.getElementById('welcomeScreen');
const quickQsEl   = document.getElementById('quickQs');
const jurisdictionSelect = document.getElementById('jurisdictionSelect');

function updateReport(data, query) {
  const reportContent = document.getElementById('reportContent');
  if (!reportContent) return;
  
  if (!data) {
    reportContent.innerHTML = `
      <div class="empty-state">
        <div style="font-size: 2.5rem; margin-bottom: 1rem; opacity: 0.5;">📊</div>
        No report generated yet. Submit a legal query to see the detailed breakdown here.
      </div>`;
    return;
  }
  
  let riskClass = 'badge-med';
  if (data.risk_level === 'HIGH') riskClass = 'badge-high';
  else if (data.risk_level === 'LOW') riskClass = 'badge-low';
  
  const confidencePct = (data.confidence * 100).toFixed(1) + '%';
  
  reportContent.innerHTML = `
    <div class="report-card">
      <h4>Subject Query</h4>
      <p style="font-style: italic; color: var(--muted); font-size: 13px;">"${query}"</p>
    </div>
    <div class="report-card" style="background: #fff;">
      <h4>Classification Metadata</h4>
      <p><strong>Legal Domain:</strong> ${data.document_type}</p>
      <p><strong>Jurisdiction:</strong> ${getJurisdiction()}</p>
      <p><strong>Model Confidence:</strong> ${confidencePct}</p>
      <p style="margin-top: 8px;"><strong>Assessed Risk:</strong> <span class="report-badge ${riskClass}">${data.risk_level}</span></p>
    </div>
    <div class="report-card" style="background: var(--surface);">
      <h4>AI Legal Summary</h4>
      <div style="font-size: 13.5px; color: var(--ink);">${formatText(data.ai_summary)}</div>
    </div>
    <button class="domain-btn" style="width: 100%; margin-top: auto; padding: 10px; font-size: 13px; font-weight: 600;" onclick="window.print()">🖨️ Print Report</button>
  `;
}

function updateQuickQuestions() {
  const qs = QUICK_QUESTIONS[currentDomain] || QUICK_QUESTIONS["General"];
  quickQsEl.innerHTML = '';
  qs.forEach(q => {
    const btn = document.createElement('button');
    btn.className = 'quick-btn';
    btn.textContent = q;
    btn.onclick = () => { userInput.value = q; sendMessage(); };
    quickQsEl.appendChild(btn);
  });
}

document.getElementById('domainGrid').addEventListener('click', e => {
  if (!e.target.matches('.domain-btn')) return;
  document.querySelectorAll('.domain-btn').forEach(b => b.classList.remove('active'));
  e.target.classList.add('active');
  currentDomain = e.target.dataset.domain;
  updateQuickQuestions();
});

document.getElementById('resetBtn').onclick = () => {
  messages = [];
  chatMessages.innerHTML = '';
  chatMessages.appendChild(welcomeScreen);
  welcomeScreen.style.display = 'block';
  updateReport(null, null);
};

userInput.addEventListener('keydown', e => {
  if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMessage(); }
});

userInput.addEventListener('input', () => {
  userInput.style.height = 'auto';
  userInput.style.height = Math.min(userInput.scrollHeight, 120) + 'px';
});

sendBtn.onclick = sendMessage;
updateQuickQuestions();

const fileUpload = document.getElementById('fileUpload');
const fileDisplay = document.getElementById('fileDisplay');
const fileName = document.getElementById('fileName');
const removeFileBtn = document.getElementById('removeFileBtn');

if(fileUpload) {
  fileUpload.addEventListener('change', function(e) {
    if (e.target.files.length > 0) {
      const file = e.target.files[0];
      fileName.textContent = file.name;
      fileDisplay.style.display = 'block';

      if (file.type === 'text/plain' || file.name.endsWith('.txt')) {
        const reader = new FileReader();
        reader.onload = function(evt) {
          userInput.value = evt.target.result;
          userInput.style.height = 'auto';
          userInput.style.height = Math.min(userInput.scrollHeight, 120) + 'px';
        };
        reader.readAsText(file);
      } else {
        userInput.value = `[Attached File: ${file.name}] `;
      }
    }
  });

  removeFileBtn.addEventListener('click', function() {
    fileUpload.value = '';
    fileDisplay.style.display = 'none';
    userInput.value = '';
    userInput.style.height = 'auto';
  });
}

function getJurisdiction() { return jurisdictionSelect.value; }

function addMessage(role, content, extraData = null) {
  welcomeScreen.style.display = 'none';
  const div = document.createElement('div');
  div.className = `message ${role === 'user' ? 'user' : 'bot'}`;

  const avatar = document.createElement('div');
  avatar.className = `avatar ${role === 'user' ? 'usr' : 'bot'}`;
  avatar.textContent = role === 'user' ? '👤' : '⚖️';

  const bubble = document.createElement('div');
  bubble.className = 'bubble';

  if (role === 'assistant') {
    const jur = getJurisdiction();
    if (extraData) {
        bubble.innerHTML = `<span class="meta-tag tag-jurisdiction">${jur}</span><span class="meta-tag tag-domain">${extraData.document_type}</span><br/>I have completed the analysis. Please view the detailed breakdown in the <strong>Analysis Report</strong> panel on the right.<br/><br/><em>Summary:</em><br/>${formatText(content)}`;
    } else {
        bubble.innerHTML = `<span class="meta-tag tag-jurisdiction">${jur}</span><span class="meta-tag tag-domain">${currentDomain}</span><br/>${formatText(content)}`;
    }
  } else {
    bubble.textContent = content;
  }

  div.appendChild(avatar);
  div.appendChild(bubble);
  chatMessages.appendChild(div);
  chatMessages.scrollTop = chatMessages.scrollHeight;
  return bubble;
}

function showTyping() {
  welcomeScreen.style.display = 'none';
  const div = document.createElement('div');
  div.className = 'message bot';
  div.id = 'typingIndicator';

  const avatar = document.createElement('div');
  avatar.className = 'avatar bot';
  avatar.textContent = '⚖️';

  const bubble = document.createElement('div');
  bubble.className = 'bubble';
  bubble.innerHTML = '<div class="typing-dots"><span></span><span></span><span></span></div>';

  div.appendChild(avatar);
  div.appendChild(bubble);
  chatMessages.appendChild(div);
  chatMessages.scrollTop = chatMessages.scrollHeight;
}

function removeTyping() {
  const el = document.getElementById('typingIndicator');
  if (el) el.remove();
}

function formatText(text) {
  return text
    .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(.*?)\*/g, '<em>$1</em>')
    .replace(/\n\n/g, '</p><p style="margin-top:0.75rem;">')
    .replace(/\n/g, '<br/>')
    .replace(/^/, '<p>')
    .replace(/$/, '</p>');
}

async function sendMessage() {
  const text = userInput.value.trim();
  if (!text || isLoading) return;

  userInput.value = '';
  userInput.style.height = 'auto';
  isLoading = true;
  sendBtn.disabled = true;

  messages.push({ role: 'user', content: text });
  addMessage('user', text);
  showTyping();

  const jurisdiction = getJurisdiction();

  try {
    const response = await fetch("/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        text: text,
        jurisdiction: getJurisdiction()
      })
    });

    const data = await response.json();

    if (!response.ok) throw new Error(data.detail || "Server error");

    const reply = data.ai_summary || "I couldn't generate a response. Please try again.";
    messages.push({ role: 'assistant', content: reply });

    removeTyping();
    addMessage('assistant', reply, data);
    updateReport(data, text);

  } catch (err) {
    removeTyping();
    welcomeScreen.style.display = 'none';
    const errDiv = document.createElement('div');
    errDiv.className = 'error-msg';
    // Provide a helpful fallback message since the API endpoint is likely not running yet
    errDiv.textContent = `⚠️ Error: ${err.message || 'Could not connect to the backend. Is your API running?'}`;
    chatMessages.appendChild(errDiv);
    chatMessages.scrollTop = chatMessages.scrollHeight;
    messages.pop();
  } finally {
    isLoading = false;
    sendBtn.disabled = false;
  }
}
