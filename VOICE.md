# Local voice and judging

The optional Python service runs on the same computer as the host browser. It uses [Ollama](https://ollama.com/), [faster-whisper](https://github.com/SYSTRAN/faster-whisper) and [Kokoro](https://github.com/thewh1teagle/kokoro-onnx). Allow several GB of disk space. Install uv and Ollama, then run in PowerShell.

```powershell
ollama pull qwen3:4b-instruct
uv venv --python 3.12 work/voiceenv
uv pip install --python work/voiceenv/Scripts/python.exe -r voice-requirements.txt
New-Item -ItemType Directory -Force -Path work/whisper
foreach ($name in 'kokoro-v1.0.int8.onnx','voices-v1.0.bin') {
    Invoke-WebRequest "https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/$name" -OutFile "work/$name"
}
foreach ($name in 'model.bin','config.json','tokenizer.json','vocabulary.txt') {
    Invoke-WebRequest "https://huggingface.co/Systran/faster-whisper-base.en/resolve/main/$name" -OutFile "work/whisper/$name"
}
work/voiceenv/Scripts/python.exe voice_service.py
```

Start Next.js in another terminal. Visit `http://127.0.0.1:3000/setup?mode=ai`. Use **Preview judge** to check sound. Local English transcription runs at the end of each turn. The first request may take longer as models load.

Use `IUBDC_MODELS` for a different model directory. To allow one hosted origin set `IUBDC_ORIGIN` to the exact HTTPS origin without a path, then restart the worker. Choose Connect free AI from that computer. Local browser permissions may be required. The service binds to loopback. AI processing is local but public sessions still upload their recordings and transcripts to the website.

