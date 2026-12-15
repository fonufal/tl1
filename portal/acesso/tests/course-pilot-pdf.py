#!/usr/bin/env python3
"""Generate only synthetic TL1 pilot PDFs; no credentials or external services."""
import argparse
import hashlib
from pathlib import Path

FIXTURES = {
    "TL1-PILOTO-A-V1.pdf": ("TURMA A - V1", "Conteudo sintetico A: contraste entre duas hipoteses."),
    "TL1-PILOTO-A-V2.pdf": ("TURMA A - V2", "Conteudo sintetico A revisado: evidencia e reconsideracao."),
    "TL1-PILOTO-B-V1.pdf": ("TURMA B - V1", "Conteudo sintetico B: unidades e criterios de classificacao."),
}

def pdf_fixture(title, content):
    def esc(x):
        return x.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")
    stream = (
        "0 0.15 0.5 rg BT /F1 28 Tf 60 730 Td (TL1 - PILOTO SEM DADOS REAIS) Tj ET\n"
        "0 0 0 rg BT /F1 22 Tf 60 679 Td (" + esc(title) + ") Tj ET\n"
        "BT /F1 14 Tf 60 633 Td (" + esc(content) + ") Tj ET\n"
    ).encode("ascii")
    objs = [
        b"<< /Type /Catalog /Pages 2 0 R >>",
        b"<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
        b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
        b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
        b"<< /Length " + str(len(stream)).encode() + b" >>\nstream\n" + stream + b"endstream",
    ]
    out = bytearray(b"%PDF-1.4\n%\xe2\xe3\xcf\xd3\n")
    offsets = []
    for num, obj in enumerate(objs, 1):
        offsets.append(len(out))
        out += str(num).encode() + b" 0 obj\n" + obj + b"\nendobj\n"
    index = len(out)
    out += b"xref\n0 6\n0000000000 65535 f \n"
    for offset in offsets:
        out += ("%010d 00000 n \n" % offset).encode()
    out += b"trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n" + str(index).encode() + b"\n%%EOF\n"
    assert out[index:index + 4] == b"xref"
    for num, offset in enumerate(offsets, 1):
        assert out[offset:].startswith(("%d 0 obj\n" % num).encode())
    return bytes(out)

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("output_dir", nargs="?", help="pasta privada já existente; sem argumento, não escreve")
    args = parser.parse_args()
    path = Path(args.output_dir) if args.output_dir else None
    if path is not None and not path.is_dir():
        parser.error("a pasta de saída não existe")
    digests = []
    for filename, payload in FIXTURES.items():
        pdf = pdf_fixture(*payload)
        digest = hashlib.sha256(pdf).hexdigest()
        if path:
            with (path / filename).open("xb") as f:
                f.write(pdf)
        print(digest, len(pdf), filename)
        digests.append(digest)
    assert len(set(digests)) == len(FIXTURES)

if __name__ == "__main__":
    main()
