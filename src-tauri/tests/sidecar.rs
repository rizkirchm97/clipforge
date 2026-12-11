//! The FFmpeg sidecars (tauri.conf.json `bundle.externalBin`) sit next to the app executable and run.

use std::path::PathBuf;
use std::process::Command;

/// tauri-build copies each sidecar, without its target-triple suffix, to target/<profile>/, next to
/// the app. Test binaries sit deeper (deps/ or build/<pkg>/<hash>/out/), so walk up to the profile dir.
fn sidecar(name: &str) -> Option<PathBuf> {
    let exe = std::env::current_exe().ok()?;
    let file = format!("{name}{}", std::env::consts::EXE_SUFFIX);
    exe.ancestors()
        .skip(1)
        .map(|dir| dir.join(&file))
        .find(|path| path.is_file())
}

#[test]
fn ffmpeg_and_ffprobe_sidecars_run_and_are_lgpl() {
    for name in ["ffmpeg", "ffprobe"] {
        let Some(path) = sidecar(name) else {
            eprintln!("skipped: {name} is not next to the executable (run `bun run ffmpeg:fetch`)");
            return;
        };
        let out = Command::new(&path)
            .arg("-version")
            .output()
            .unwrap_or_else(|e| panic!("{}: {e}", path.display()));
        assert!(
            out.status.success(),
            "{name} -version failed: {}",
            String::from_utf8_lossy(&out.stderr)
        );
        let text = String::from_utf8_lossy(&out.stdout);
        assert!(text.starts_with(&format!("{name} version ")), "{text}");
        for flag in ["--enable-gpl", "--enable-nonfree", "--enable-version3"] {
            assert!(!text.contains(flag), "{name} was configured with {flag}");
        }
    }
}
