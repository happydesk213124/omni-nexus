"""Build a local INT8 checkpoint from the MeanFlow model, retaining its sampler settings."""
import os
import shutil
import tempfile
from pathlib import Path


def prepare():
    target = Path(os.environ["IRODORI_CHECKPOINT"])
    tokenizer = target.parent / "tokenizer"
    if target.is_file() and (tokenizer / "tokenizer.json").is_file():
        print("Using cached Fast INT8 model.")
        return

    import torch
    from safetensors.torch import save_file
    from irodori_tts.checkpoint import (build_model, download_hf_checkpoint, load_checkpoint,
                                        read_safetensors_metadata)
    from irodori_tts.quantization import flatten_quantized_state_dict, quantize_model

    source = Path(download_hf_checkpoint(os.environ["IRODORI_HF_CHECKPOINT"]))
    print("Converting Fast to INT8 on CPU. This only runs once.", flush=True)
    model = build_model(load_checkpoint(source)).eval()
    if model.cfg.flow_parameterization != "meanflow":
        raise ValueError("Expected a v5 MeanFlow checkpoint.")
    model.to(dtype=torch.bfloat16)
    layers = quantize_model(model, profile="core")
    weights, metadata = flatten_quantized_state_dict(
        model.state_dict(), base_metadata=read_safetensors_metadata(source),
        profile="core", compute_dtype=torch.bfloat16, quantized_modules=len(layers),
    )
    # Publish the checkpoint last so an interrupted conversion can be retried.
    target.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=target.parent) as tmp:
        staged = Path(tmp) / target.name
        save_file(weights, staged, metadata=metadata)
        shutil.copytree(source.parent / "tokenizer", tokenizer, dirs_exist_ok=True)
        staged.replace(target)
    print(f"Fast INT8 ready: {len(layers)} layers.")


if __name__ == "__main__":
    prepare()
