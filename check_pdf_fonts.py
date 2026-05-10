# -*- coding: utf-8 -*-
import os

# 检查PDF文件是否包含中文字体数据
def check_pdf_fonts(filename):
    """检查PDF文件是否包含字体数据"""
    if not os.path.exists(filename):
        print(f"文件不存在: {filename}")
        return
    
    with open(filename, 'rb') as f:
        content = f.read()
    
    print(f"\n=== 检查 {filename} ({len(content)} bytes) ===")
    
    # 检查是否包含字体名称
    font_indicators = [
        b'/Font', b'/Type1', b'/TrueType', b'/Type0',
        b'SimHei', b'simhei', b'Microsoft', b'microsoft',
        b'SimSun', b'simsun', b'YaHei'
    ]
    
    found = []
    for indicator in font_indicators:
        if indicator in content:
            found.append(indicator.decode('utf-8', errors='ignore'))
    
    if found:
        print(f"找到字体相关标记: {found}")
    else:
        print("未找到中文字体标记")
    
    # 检查是否包含字体流数据
    if b'/FontFile' in content or b'/FontFile2' in content or b'/FontFile3' in content:
        print("包含字体文件数据")
    else:
        print("不包含字体文件数据")
    
    # 检查是否为空或只有基本内容
    if len(content) < 500:
        print("警告: 文件太小，可能有问题")

# 检查所有生成的PDF文件
files = [
    'test_canvas_chinese.pdf',
    'test_xhtml2pdf_default_css.pdf',
    'test_xhtml2pdf_callback.pdf',
    'test_important_font.pdf',
    'test_real_template.pdf',
    'test_fontface_decl.pdf',
    'test_debug5.pdf',
    'test_canvas_direct.pdf'
]

for f in files:
    check_pdf_fonts(f)

# 同时检查系统字体文件是否存在
print("\n=== 检查系统字体文件 ===")
_WIN_FONTS = os.path.join(os.environ.get('WINDIR', 'C:\\Windows'), 'Fonts')
fonts_to_check = [
    'simhei.ttf',
    'msyh.ttc',
    'simsun.ttc'
]

for font in fonts_to_check:
    path = os.path.join(_WIN_FONTS, font)
    exists = os.path.exists(path)
    size = os.path.getsize(path) if exists else 0
    print(f"  {font}: {'存在' if exists else '不存在'} ({size} bytes)" if exists else f"  {font}: 不存在")