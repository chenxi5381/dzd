# -*- coding: utf-8 -*-
import xhtml2pdf
print('xhtml2pdf version:', xhtml2pdf.__version__)

# 查看 xhtml2pdf 包的安装位置和内容
import os
print('\nxhtml2pdf path:', os.path.dirname(xhtml2pdf.__file__))

# 列出 xhtml2pdf 目录中的文件
xhtml2pdf_path = os.path.dirname(xhtml2pdf.__file__)
print('\nFiles in xhtml2pdf:')
for f in os.listdir(xhtml2pdf_path):
    print(f'  {f}')