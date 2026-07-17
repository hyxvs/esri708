# -*- coding: utf-8 -*-
import codecs
import re

file_path = r'c:\Users\hyx\Desktop\trae\frontend\src\views\DashboardModule.vue'

with codecs.open(file_path, 'r', 'utf-8') as f:
    content = f.read()

# The garbled characters are often shown as U+E11F or similar private use chars
# Let's find and replace them

# First, let's see what private use characters exist
private_use_pattern = re.compile(r'[\ue000-\uf8ff]')
matches = set(private_use_pattern.findall(content))
print("Private use characters found:", [hex(ord(c)) for c in matches])

# Direct replacements for the specific garbled strings
replacements = [
    # Line 100: 鍛婅\ue11f鍥炴斁 -> 告警回放
    (u'\u7df9\u3143\ue11f\u92d7\u74b2', u'\u544a\u8b66\u56de\u653e'),
    # Line 124: 楂橀\ue11f闄╄€佷汉 -> 高风险老人
    (u'\u6986\u57d2\ue11f\u95f4\u74c1\u20ac\u4eba', u'\u9ad8\u98ce\u9669\u8001\u4eba'),
    # Line 128: 鍛婅\ue11f鏁伴噺 -> 告警数量
    (u'\u7df9\u3143\ue11f\u92d7\u5169\u70b9', u'\u544a\u8b66\u6570\u91cf'),
    # Line 138: 鍛婅\ue11f鍒楄〃 -> 告警列表
    (u'\u7df9\u3143\ue11f\u92d7\u690d\u5217', u'\u544a\u8b66\u5217\u8868'),
    # Line 157: 椋庨櫓鎺掕$? -> 风险排名
    (u'\u6986\u98a0\u69e8\u9340\u6369\ue11f', u'\u98ce\u9669\u6392\u540d'),
    # Line 165: 椋庨櫓级别 -> risk级别 (already partially fixed, just need 椋庨櫓)
    (u'\u6986\u98a0\u69e8\u9340', u'\u98ce\u9669'),
    # Line 175: 鍛婅\ue11f -> 告警
    (u'\u7df9\u3143\ue11f', u'\u544a\u8b66'),
    # Line 176: 楂樺嵄鍛婅\ue11f -> 高危告警
    (u'\u6986\u69a1\u96c1\u7df9\u3143\ue11f', u'\u9ad8\u5371\u544a\u8b66'),
    # Line 186: 楂橀\ue11f闄╄€佷汉 -> 高风险老人
    (u'\u6986\u57d2\ue11f\u95f4\u74c1\u20ac\u4eba', u'\u9ad8\u98ce\u9669\u8001\u4eba'),
    # Line 215: 鏀\ue11f寮€鍏炽€侀€忔槑搴\ue11f€侀『搴忎笌鍥句緥
    (u'\u92c0\ue11f\u7eaa\u5f00\u542f\u5f3f\u3143\u20ac\u65e5\u78a7\u6b63\u83b1\u3143\ue11f\u20ac\u4eba\u3000\u793a\u4f8b', u'\u652f\u6301\u5f00\u542f\u900f\u660e\u5ea6\u548c\u5b9a\u4e49\u4e0e\u793a\u4f8b'),
    # Line 278: 鏃堕棿 -> 时间 (already partially fixed)
    (u'\u94bb\u9694\u67f5', u'\u65f6\u95f4'),
    # Line 400: 杩$?4灏忔椂 -> 近4小时
    (u'\u6748\ue11f\u34\u6f6b\u5927\u65f6', u'\u8fd1\u5c0f\u65f6'),
    # Line 428: 浠婃棩鍛婅\ue11f -> 今日告警
    (u'\u6dfa\u5a65\u65e5\u7df9\u3143\ue11f', u'\u4eca\u65e5\u544a\u8b66'),
]

for old, new in replacements:
    content = content.replace(old, new)

with codecs.open(file_path, 'w', 'utf-8') as f:
    f.write(content)

print("Done")
