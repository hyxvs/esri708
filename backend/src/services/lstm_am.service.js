const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

const PYTHON_BIN = process.env.PYTHON_BIN || 'python';
const MODEL_DIR = path.join(__dirname, '../models/lstm_am');
const TRAIN_SCRIPT = path.join(MODEL_DIR, 'train.py');
const INFER_SCRIPT = path.join(MODEL_DIR, 'infer.py');
const ARTIFACT_DIR = path.join(MODEL_DIR, 'artifacts');
const STATUS_FILE = path.join(ARTIFACT_DIR, 'status.json');
const RESULT_MARKER = 'RESULT_JSON:';

function safeParseJson(text) {
    try {
        return JSON.parse(text);
    } catch (_error) {
        return null;
    }
}

function extractResultJson(stdout) {
    const markerIndex = stdout.lastIndexOf(RESULT_MARKER);
    if (markerIndex >= 0) {
        const payload = stdout.slice(markerIndex + RESULT_MARKER.length).trim();
        const parsed = safeParseJson(payload);
        if (parsed) {
            return parsed;
        }
    }

    const lines = stdout
        .split(/\r?\n/)
        .map(line => line.trim())
        .filter(Boolean)
        .reverse();

    for (const line of lines) {
        const parsed = safeParseJson(line);
        if (parsed) {
            return parsed;
        }
    }
    return null;
}

function runPythonScript(scriptPath, args = [], options = {}) {
    const {
        timeoutMs = 10 * 60 * 1000,
        onStdoutLine = null
    } = options;

    return new Promise((resolve, reject) => {
        const child = spawn(PYTHON_BIN, [scriptPath, ...args], {
            cwd: MODEL_DIR,
            env: {
                ...process.env,
                PYTHONIOENCODING: 'utf-8'
            }
        });

        let stdout = '';
        let stderr = '';
        let timedOut = false;

        const timer = setTimeout(() => {
            timedOut = true;
            child.kill('SIGTERM');
        }, timeoutMs);

        child.stdout.on('data', (data) => {
            const text = data.toString();
            stdout += text;

            if (typeof onStdoutLine === 'function') {
                text.split(/\r?\n/).forEach((line) => {
                    const trimmed = line.trim();
                    if (trimmed) {
                        onStdoutLine(trimmed);
                    }
                });
            }
        });

        child.stderr.on('data', (data) => {
            stderr += data.toString();
        });

        child.on('error', (error) => {
            clearTimeout(timer);
            reject(error);
        });

        child.on('close', (code) => {
            clearTimeout(timer);

            if (timedOut) {
                const error = new Error(`Python script timeout: ${path.basename(scriptPath)}`);
                error.stdout = stdout;
                error.stderr = stderr;
                reject(error);
                return;
            }

            const parsed = extractResultJson(stdout);
            if (code !== 0) {
                const error = new Error(`Python script exited with code ${code}: ${path.basename(scriptPath)}`);
                error.stdout = stdout;
                error.stderr = stderr;
                error.parsed = parsed;
                reject(error);
                return;
            }

            if (!parsed) {
                const error = new Error(`Failed to parse python result: ${path.basename(scriptPath)}`);
                error.stdout = stdout;
                error.stderr = stderr;
                reject(error);
                return;
            }

            resolve({
                parsed,
                stdout,
                stderr
            });
        });
    });
}

function readLstmAmStatus() {
    if (!fs.existsSync(STATUS_FILE)) {
        return {
            ready: false,
            modelName: 'LSTM-AM',
            trainedAt: null,
            models: {}
        };
    }

    try {
        const text = fs.readFileSync(STATUS_FILE, 'utf8');
        return JSON.parse(text);
    } catch (_error) {
        return {
            ready: false,
            modelName: 'LSTM-AM',
            trainedAt: null,
            models: {},
            error: 'invalid_status_file'
        };
    }
}

async function trainLstmAmModel(options = {}) {
    if (!fs.existsSync(TRAIN_SCRIPT)) {
        throw new Error(`LSTM-AM train script not found: ${TRAIN_SCRIPT}`);
    }

    const epochs = Number.isFinite(Number(options.epochs)) ? Math.max(5, Number(options.epochs)) : 40;
    const alarmSeqLen = Number.isFinite(Number(options.alarmSeqLen)) ? Math.max(12, Number(options.alarmSeqLen)) : 24;
    const dispatchSeqLen = Number.isFinite(Number(options.dispatchSeqLen)) ? Math.max(4, Number(options.dispatchSeqLen)) : 8;
    const elderlySeqLen = Number.isFinite(Number(options.elderlySeqLen)) ? Math.max(3, Number(options.elderlySeqLen)) : 7;

    const args = [
        '--epochs', String(epochs),
        '--alarm-seq-len', String(alarmSeqLen),
        '--dispatch-seq-len', String(dispatchSeqLen),
        '--elderly-seq-len', String(elderlySeqLen)
    ];

    const progress = {
        value: 0,
        stage: 'starting'
    };

    const { parsed } = await runPythonScript(TRAIN_SCRIPT, args, {
        timeoutMs: 20 * 60 * 1000,
        onStdoutLine: (line) => {
            if (line.startsWith('PROGRESS:')) {
                const next = Number(line.replace('PROGRESS:', '').trim());
                if (Number.isFinite(next)) {
                    progress.value = Math.max(0, Math.min(100, next));
                    progress.stage = 'training';
                }
            }
        }
    });

    return {
        ...parsed,
        progress
    };
}

async function inferLstmAm(options = {}) {
    if (!fs.existsSync(INFER_SCRIPT)) {
        throw new Error(`LSTM-AM infer script not found: ${INFER_SCRIPT}`);
    }

    const task = typeof options.task === 'string' ? options.task : 'all';
    const forecastHours = Number.isFinite(Number(options.forecastHours))
        ? Math.max(1, Math.min(72, Number(options.forecastHours)))
        : 24;

    const args = ['--task', task, '--forecast-hours', String(forecastHours)];
    const { parsed } = await runPythonScript(INFER_SCRIPT, args, {
        timeoutMs: 5 * 60 * 1000
    });
    return parsed;
}

module.exports = {
    ARTIFACT_DIR,
    STATUS_FILE,
    readLstmAmStatus,
    trainLstmAmModel,
    inferLstmAm
};

