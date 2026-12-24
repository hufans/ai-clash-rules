#!/bin/sh
. /usr/share/openclash/ruby.sh
. /usr/share/openclash/log.sh
. /lib/functions.sh

# 目标路径：/etc/openclash/custom/openclash_custom_overwrite.sh
# 作用：每次 OpenClash 启动或订阅更新时，自动注入 AI / YouTube 规则集与 DNS 防环路配置

LOG_FILE="/tmp/openclash.log"
CONFIG_FILE="$1"

LOG_TIP "Applying persistent AI rules & DNS overwrite..."

# 1. 防止订阅更新后出现 DNS 环路（覆盖可能带入的 127.0.0.1:7874）
ruby_edit "$CONFIG_FILE" "['dns']['default-nameserver']" "['223.5.5.5', '119.29.29.29']"
ruby_edit "$CONFIG_FILE" "['dns']['proxy-server-nameserver']" "['223.5.5.5', '119.29.29.29']"

# 2. 注入独立 AI 策略组（默认首选 US，避开香港等地区限制；按需调整你订阅中的地区组名）
ruby_arr_insert_hash "$CONFIG_FILE" "['proxy-groups']" "1" "{'name'=>'AI','type'=>'select','proxies'=>['US','JP','SG','TW','Proxies']}"

# 3. 挂载本仓库的 rule-providers（Mihomo / Clash Meta 原生 text 格式）
ruby_merge_hash "$CONFIG_FILE" "['rule-providers']" "'AI'=>{'type'=>'http','behavior'=>'classical','format'=>'text','url'=>'https://raw.githubusercontent.com/hufans/ai-clash-rules/main/rules/AI.list','path'=>'./rule_provider/AI.list','interval'=>86400}"
ruby_merge_hash "$CONFIG_FILE" "['rule-providers']" "'YouTube'=>{'type'=>'http','behavior'=>'classical','format'=>'text','url'=>'https://raw.githubusercontent.com/hufans/ai-clash-rules/main/rules/YouTube.list','path'=>'./rule_provider/YouTube.list','interval'=>86400}"

# 4. 最高优先级插入 AI 与 YouTube 分流规则
ruby_arr_insert "$CONFIG_FILE" "['rules']" "0" "RULE-SET,AI,AI"
ruby_arr_insert "$CONFIG_FILE" "['rules']" "1" "RULE-SET,YouTube,YouTube"

LOG_TIP "Persistent AI rules & DNS overwrite applied"
