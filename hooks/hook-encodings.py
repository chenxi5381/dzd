from PyInstaller.utils.hooks import collect_submodules, collect_data_files

hiddenimports = collect_submodules('encodings')
datas = collect_data_files('encodings')
