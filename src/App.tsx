import React, { useState, useRef, useMemo } from 'react';
import * as xlsx from 'xlsx';
import Papa from 'papaparse';
import { Upload, Mail, CheckCircle2, AlertCircle, Users, User, Settings, X, Save } from 'lucide-react';

type Mode = 'single' | 'multiple';

interface ExcelRow {
    [key: string]: any;
}

export default function App() {
    const [mode, setMode] = useState<Mode>('multiple');
    const [showSettings, setShowSettings] = useState(false);
    const [smtpEmail, setSmtpEmail] = useState(() => localStorage.getItem('smtpEmail') || '');
    const [smtpPassword, setSmtpPassword] = useState(() => localStorage.getItem('smtpPassword') || '');
    const [singleEmail, setSingleEmail] = useState('');
    const [subject, setSubject] = useState('');
    const [body, setBody] = useState('Hi <NAME>,\n\nYour id is: <ID>');
    const [focusedInput, setFocusedInput] = useState<'subject' | 'body'>('body');

    const [fileData, setFileData] = useState<ExcelRow[]>([]);
    const [headers, setHeaders] = useState<string[]>([]);
    const [fileName, setFileName] = useState('');
    const [emailColumn, setEmailColumn] = useState('');

    const [status, setStatus] = useState<{ type: 'success' | 'error', text: string } | null>(null);
    const [isSending, setIsSending] = useState(false);

    const fileInputRef = useRef<HTMLInputElement>(null);

    const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        setFileName(file.name);
        setEmailColumn(''); // Reset email column on new file upload

        // Check if CSV
        if (file.name.endsWith('.csv')) {
            Papa.parse(file, {
                complete: (results) => {
                    const data = results.data as any[][];
                    if (data.length > 0) {
                        const h = data[0] as string[];
                        setHeaders(h);
                        const formatted = data.slice(1).map(row => {
                            const obj: ExcelRow = {};
                            h.forEach((head, i) => {
                                obj[head] = row[i];
                            });
                            return obj;
                        });
                        setFileData(formatted.filter(r => Object.keys(r).some(k => r[k])));

                        // Auto-detect email column
                        const emailCol = h.find(head => head.toLowerCase().includes('email') || head.toLowerCase() === 'mail');
                        if (emailCol) setEmailColumn(emailCol);
                    }
                },
                header: false,
            });
        } else {
            // Parse with xlsx
            const reader = new FileReader();
            reader.onload = (e) => {
                const data = e.target?.result;
                const workbook = xlsx.read(data, { type: 'binary' });
                const sheetName = workbook.SheetNames[0];
                const sheet = workbook.Sheets[sheetName];
                const json = xlsx.utils.sheet_to_json<ExcelRow>(sheet);

                if (json.length > 0) {
                    const h = Object.keys(json[0]);
                    setHeaders(h);
                    setFileData(json);

                    // Auto-detect email column
                    const emailCol = h.find(head => head.toLowerCase().includes('email') || head.toLowerCase() === 'mail');
                    if (emailCol) setEmailColumn(emailCol);
                }
            };
            reader.readAsBinaryString(file);
        }
    };

    const insertTag = (tag: string) => {
        if (focusedInput === 'subject') {
            setSubject(prev => prev + `<${tag}>`);
        } else {
            setBody(prev => prev + `<${tag}>`);
        }
    };

    const previewBody = useMemo(() => {
        let preview = body;
        if (mode === 'multiple' && fileData.length > 0) {
            const sample = fileData[0];
            headers.forEach(h => {
                preview = preview.replaceAll(`<${h}>`, String(sample[h] || ''));
            });
        } else if (mode === 'single') {
            // Placeholder
            preview = preview.replaceAll(/<[^>]+>/g, '[value]');
        }
        return preview;
    }, [body, fileData, mode, headers]);

    const previewSubject = useMemo(() => {
        let preview = subject;
        if (mode === 'multiple' && fileData.length > 0) {
            const sample = fileData[0];
            headers.forEach(h => {
                preview = preview.replaceAll(`<${h}>`, String(sample[h] || ''));
            });
        } else if (mode === 'single') {
            // Placeholder
            preview = preview.replaceAll(/<[^>]+>/g, '[value]');
        }
        return preview;
    }, [subject, fileData, mode, headers]);

    const saveSettings = () => {
        localStorage.setItem('smtpEmail', smtpEmail);
        localStorage.setItem('smtpPassword', smtpPassword);
        setShowSettings(false);
        setStatus({ type: 'success', text: 'Settings saved successfully!' });
    };

    const handleSend = async () => {
        if (mode === 'single' && !singleEmail) {
            setStatus({ type: 'error', text: 'Please enter a recipient email.' });
            return;
        }
        if (mode === 'multiple' && (!fileData.length || !emailColumn)) {
            setStatus({ type: 'error', text: 'Please upload a valid data file and select which column contains the Email IDs.' });
            return;
        }
        if (!subject || !body) {
            setStatus({ type: 'error', text: 'Please enter both subject and body.' });
            return;
        }

        setIsSending(true);
        setStatus(null);

        try {
            if (mode === 'single') {
                const response = await fetch('http://localhost:3001/api/send-email', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        to: singleEmail,
                        subject: previewSubject,
                        html: previewBody, // or `body` if you prefer raw tags, but previewBody replaces placeholders if applicable
                        senderEmail: smtpEmail,
                        senderPass: smtpPassword
                    })
                });

                if (!response.ok) throw new Error('Failed to send');

                setStatus({ type: 'success', text: `Successfully sent email to ${singleEmail}!` });
            } else {
                // Batch Send
                let successCount = 0;

                for (const row of fileData) {
                    const email = row[emailColumn];
                    if (!email) continue;

                    let personalizedBody = body;
                    let personalizedSubject = subject;
                    headers.forEach(h => {
                        personalizedBody = personalizedBody.replaceAll(`<${h}>`, String(row[h] || ''));
                        personalizedSubject = personalizedSubject.replaceAll(`<${h}>`, String(row[h] || ''));
                    });

                    const response = await fetch('http://localhost:3001/api/send-email', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                            to: email,
                            subject: personalizedSubject,
                            html: personalizedBody.replace(/\n/g, '<br>'), // Convert newlines to HTML breaks since nodemailer supports HTML
                            senderEmail: smtpEmail,
                            senderPass: smtpPassword
                        })
                    });

                    if (response.ok) successCount++;
                }

                setStatus({ type: 'success', text: `Successfully sent ${successCount} automated emails!` });
            }
        } catch (error) {
            console.error(error);
            setStatus({ type: 'error', text: 'Error sending emails. Make sure the Node.js backend is running on port 3001.' });
        } finally {
            setIsSending(false);
        }
    };

    return (
        <div className="app-container">
            <button className="settings-btn" onClick={() => setShowSettings(true)} title="Settings">
                <Settings size={22} />
            </button>

            {showSettings && (
                <div className="modal-overlay">
                    <div className="modal-content">
                        <div className="modal-header">
                            <h2>Email Settings</h2>
                            <button className="close-btn" onClick={() => setShowSettings(false)}>
                                <X size={24} />
                            </button>
                        </div>
                        <div className="form-group">
                            <label>Sender Email ID</label>
                            <input
                                type="email"
                                className="input-field"
                                placeholder="your-email@gmail.com"
                                value={smtpEmail}
                                onChange={e => setSmtpEmail(e.target.value)}
                            />
                        </div>
                        <div className="form-group">
                            <label>16-Digit App Password</label>
                            <input
                                type="password"
                                className="input-field"
                                placeholder="abcd efgh ijkl mnop"
                                value={smtpPassword}
                                onChange={e => setSmtpPassword(e.target.value)}
                            />
                            <small style={{ color: 'var(--text-secondary)', fontSize: '0.85rem', marginTop: '0.5rem', lineHeight: '1.4', display: 'block' }}>
                                Required for sending emails via Gmail.<br />
                                1. Enable 2-Step Verification in your Google Account.<br />
                                2. Go to <a href="https://myaccount.google.com/apppasswords" target="_blank" rel="noopener noreferrer" style={{ color: '#a78bfa', textDecoration: 'underline' }}>App Passwords</a>.<br />
                                3. Create a new app and paste the 16-character password here.
                            </small>
                        </div>
                        <button className="btn-primary" onClick={saveSettings}>
                            <Save size={18} /> Save Settings
                        </button>
                    </div>
                </div>
            )}

            <div className="header">
                <h1>Email Automation Pro</h1>
                <p>Smart, dynamic email campaigns powered by your dataset</p>
            </div>

            <div className="mode-toggle">
                <button
                    className={`mode-btn ${mode === 'single' ? 'active' : ''}`}
                    onClick={() => setMode('single')}
                >
                    <User className="icon" size={18} /> Single Send
                </button>
                <button
                    className={`mode-btn ${mode === 'multiple' ? 'active' : ''}`}
                    onClick={() => setMode('multiple')}
                >
                    <Users className="icon" size={18} /> Batch Send
                </button>
            </div>

            <div className="row">
                {/* Left Column Controls */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>

                    {mode === 'single' ? (
                        <div className="form-group">
                            <label>Recipient Email</label>
                            <input
                                type="email"
                                className="input-field"
                                placeholder="john.doe@example.com"
                                value={singleEmail}
                                onChange={e => setSingleEmail(e.target.value)}
                            />
                        </div>
                    ) : (
                        <div className="form-group">
                            <label>Data Source (Excel / CSV)</label>
                            <div
                                className="file-upload"
                                onClick={() => fileInputRef.current?.click()}
                            >
                                <Upload className="upload-icon" />
                                {fileName ? (
                                    <p><strong>{fileName}</strong> ({fileData.length} rows)</p>
                                ) : (
                                    <p>Click to browse Excel or CSV files</p>
                                )}
                                <input
                                    type="file"
                                    ref={fileInputRef}
                                    accept=".csv, .xlsx, .xls"
                                    onChange={handleFileUpload}
                                />
                            </div>

                            {headers.length > 0 && (
                                <div style={{ marginTop: '1.25rem' }}>
                                    <label style={{ display: 'block', marginBottom: '0.5rem' }}>Recipient Email Column</label>
                                    <select
                                        className="input-field"
                                        value={emailColumn}
                                        onChange={(e) => setEmailColumn(e.target.value)}
                                        style={{ marginBottom: '1.25rem', padding: '0.75rem' }}
                                    >
                                        <option value="" disabled>Select which column has the emails</option>
                                        {headers.map(h => (
                                            <option key={h} value={h}>{h}</option>
                                        ))}
                                    </select>

                                    <label style={{ display: 'block', marginBottom: '0.5rem' }}>Available Tags (Click to insert)</label>
                                    <div className="tags-container">
                                        {headers.map(h => (
                                            <span key={h} className="tag" onClick={() => insertTag(h)}>
                                                &lt;{h}&gt;
                                            </span>
                                        ))}
                                    </div>
                                </div>
                            )}
                        </div>
                    )}

                    <div className="form-group">
                        <label>Subject</label>
                        <input
                            type="text"
                            className="input-field"
                            placeholder="e.g. Action Required: Your Account Details"
                            value={subject}
                            onChange={e => setSubject(e.target.value)}
                            onFocus={() => setFocusedInput('subject')}
                        />
                    </div>

                </div>

                {/* Right Column Composer */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
                    <div className="form-group">
                        <label>Message Content</label>
                        <textarea
                            className="input-field"
                            rows={6}
                            value={body}
                            onChange={e => setBody(e.target.value)}
                            onFocus={() => setFocusedInput('body')}
                            placeholder="Type your email context here. Use <Tag> for dynamic values..."
                        />
                    </div>

                    <div className="form-group">
                        <label>Live Preview {mode === 'multiple' && fileData.length > 0 && '(Row 1)'}</label>
                        <div className="preview-box">
                            <div style={{ paddingBottom: '0.5rem', marginBottom: '0.5rem', borderBottom: '1px solid var(--border)' }}>
                                <strong>Subject:</strong> {previewSubject}
                            </div>
                            <div>
                                {previewBody}
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            {status && (
                <div className={`message ${status.type}`}>
                    {status.type === 'success' ? <CheckCircle2 size={20} /> : <AlertCircle size={20} />}
                    {status.text}
                </div>
            )}

            <button className="btn-primary" onClick={handleSend} disabled={isSending}>
                {isSending ? 'Processing...' : (
                    <>
                        <Mail size={20} />
                        {mode === 'multiple' ? `Send ${fileData.length || '0'} Emails` : 'Send Email'}
                    </>
                )}
            </button>

        </div>
    );
}
