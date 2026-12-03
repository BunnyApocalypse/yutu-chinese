#!/bin/sh
# Daily (yutu-restart-updated.timer): restarts the programs facing the
# internet if an update replaced their files. dnf-automatic puts updates in
# (Node, OpenSSL, OpenSSH...), but a program already running keeps using the
# old copy, holes and all, until it is restarted.
#
# How it knows: an updated file is deleted and a new one put in its place,
# while a program that had it open keeps the old one, which /proc/<pid>/maps
# (the files a program has loaded) then lists with "(deleted)" after it. Only
# files under /usr count (programs and their libraries). dnf's own
# needs-restarting tool does this by comparing times instead, which goes
# wrong when the server is itself a container (it misses everything).
#
# Only these three are restarted, a few seconds each: learners' apps don't
# notice (syncing waits and tries again), and logged-in SSH sessions stay.
# Anything else waits for the weekly restart of the machine, if an update
# needs one (yutu-reboot.timer). Written by Ansible (deploy/setup.yml).

for unit in yutu-sync.service caddy.service sshd.service; do
  pid=$(systemctl show --property=MainPID --value "$unit")
  # 0: the service isn't running (or doesn't exist here).
  [ -n "$pid" ] && [ "$pid" -gt 0 ] || continue
  if grep ' /usr/' "/proc/$pid/maps" | grep -q -F ' (deleted)'; then
    echo "Restarting $unit: an update replaced files it still uses"
    systemctl try-restart "$unit"
  fi
done
